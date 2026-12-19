import test from 'node:test';
import assert from 'node:assert/strict';
process.env.DATABASE_URL = 'postgres://127.0.0.1:5432/glowline_test';
process.env.REDIS_ENABLED = 'false';
const { app } = await import('../server.js');

test('API returns consistent JSON errors for invalid input and unknown routes', async t => {
  process.env.JWT_SECRET = crypto.randomUUID();
  const { issueToken } = await import('../security.js');
  const token = issueToken({id:crypto.randomUUID(),role:'owner'},process.env.JWT_SECRET);
  const headers = {Authorization:'Bearer '+token};
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;

  const invalid = await fetch(`${base}/api/projects`, { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: '{}' });
  assert.equal(invalid.status, 400);
  assert.equal((await invalid.json()).error.code, 'VALIDATION_ERROR');

  const missing = await fetch(`${base}/api/no-such-route`, {headers});
  assert.equal(missing.status, 404);
  assert.equal((await missing.json()).error.code, 'ROUTE_NOT_FOUND');
});

test('login issues a JWT, projects verify it and reject invalid bodies before SQL', async t=>{
  process.env.JWT_SECRET=crypto.randomUUID();
  const {pool}=await import('../db/postgres.js');
  const {hashPassword}=await import('../security.js');
  const password='an example phrase';
  const email='listener@example.org', id=crypto.randomUUID();
  const password_hash=await hashPassword(password);
  const query=t.mock.method(pool,'query',async (sql,values)=>{
    assert.ok(sql.includes('email = $1'));
    assert.deepEqual(values,[email]);
    return {rows:[{id,role:'owner',email,password_hash}]};
  });
  const server=app.listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  t.after(()=>server.close());
  const url='http://127.0.0.1:'+server.address().port+'/api';
  const post=(path,data,token)=>fetch(url+path,{method:'POST',headers:{
    'Content-Type':'application/json',...(token && {Authorization:'Bearer '+token})
  },body:JSON.stringify(data)});
  const login=await post('/auth/login',{email,password});
  assert.equal(login.status,200);
  const {token}=await login.json();
  assert.equal((await post('/projects',{})).status,401);
  assert.equal((await post('/projects',{},token+'bad')).status,401);
  for(const name of ['<b>Night</b>',{$ne:null},'line\u0000break'])
    assert.equal((await post('/projects',{name},token)).status,400);
  assert.equal(query.mock.callCount(),1);
});
