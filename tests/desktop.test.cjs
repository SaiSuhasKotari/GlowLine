const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {createHash} = require('node:crypto');
const Core = require('../app/core.js');
global.window = {};
require('../app/scenes.js');
const {paths, list, pathAt, makeDemo, create} = window.GlowScenes;

test('desktop packages agree on the release version', () => {
  const version = require('../app/package.json').version;
  assert.equal(require('../package.json').version, version);
  assert.equal(require('../package-lock.json').packages[''].version, version);
});

test('six scene choices and eleven edge styles', () => {
  assert.deepEqual(['None', ...list.map(([,name]) => name)],
    ['None', 'Constellation', 'Galaxy', 'Fireflies', 'Drop In', 'Vinyl Record']);
  assert.equal(create('none'), null);
  for (const [id] of list) assert.equal(typeof create(id).draw, 'function');
  assert.equal(new Set(Core.GLOWS.map(([id]) => id)).size, 11);
});

test('every sample visits the selected constellation on the shared timeline', () => {
  const {lines,duration} = makeDemo();
  assert.equal(new Set(paths.map(p => p.name)).size, 18);
  assert.equal(lines.length, 18);
  lines.forEach((line,i) => {
    assert.equal(pathAt(lines,i), paths[i]);
    assert.equal(line.words.map(w => w.w).join(' '), paths[i].sample);
    assert.ok(line.words.every(w => w.t >= line.t && w.end > w.t && w.end <= line.end));
    assert.equal(line.end, lines[i+1]?.t ?? duration);
  });
});

test('repeat choruses, blank lines, full cycles, seeking and reloading', () => {
  const lrc = Array.from({length:95}, (_,i) =>
    '['+Math.floor(i/60)+':'+String(i%60).padStart(2,'0')+']'+(i%5 ? 'Once again' : '')).join('\n');
  const {lines} = Core.parseLRC(lrc);
  const order = lines.map((l,i) => pathAt(lines,i));
  assert.equal(order[0], null);
  const sung = order.filter(Boolean);
  assert.equal(sung.length, 76);
  for (let i=0; i<sung.length; i+=18)
    assert.equal(new Set(sung.slice(i,i+18)).size, Math.min(18,sung.length-i));
  assert.ok(sung.every((p,i) => !i || p !== sung[i-1]));
  const fresh = Core.parseLRC(lrc).lines;
  for (let i=lines.length-1; i>=0; i--) assert.equal(pathAt(fresh,i), order[i]);
});

// LF-normalized source sections from SaiSuhasKotari/GlowLine v1.2.1, app/scenes.js.
const source = readFileSync(require.resolve('../app/scenes.js'),'utf8').replace(/\r\n/g,'\n');
for (const [id,next,expected] of [
  ['galaxy','fireflies','957326fa4173cc9c32d480149728911b934184fb2865bf71c354634482efa7c1'],
  ['fireflies','drop','a082ef9854db7939ed0805de223d86617407240c3be493d7e1c12120ce15fa78']
]) test(id+' matches the original v1.2.1 animation', () => {
  const section = source.slice(source.indexOf("register('"+id+"'"),source.indexOf("register('"+next+"'"));
  assert.equal(createHash('sha256').update(section).digest('hex'),expected);
});
