import test from 'node:test';
import assert from 'node:assert/strict';
import { renderAbout } from '../ssr.js';
import { Preset, PresetCollection } from '../db/mongo.js';
import { collectionInputSchema, presetInputSchema, projectInputSchema } from '../validation.js';

test('SSR renders guide content before JavaScript and includes hydration entry', () => {
  const html = renderAbout({ production: true });
  assert.match(html, /How the studio works/);
  assert.match(html, /aria-expanded="false"/);
  assert.match(html, /assets\/ssr-entry\.js/);
  assert.match(renderAbout(), /src\/ssr-entry\.js/);
});

test('Mongo embeds config and references a separate collection', () => {
  assert.equal(Preset.schema.path('collectionId').options.ref, 'PresetCollection');
  assert.equal(Preset.schema.path('collectionId').instance, 'ObjectId');
  assert.ok(Preset.schema.path('config'));
  assert.ok(PresetCollection.schema.path('name'));
});

test('input validation rejects query operators and control characters', () => {
  assert.equal(projectInputSchema.safeParse({ name: { $ne: null } }).success, false);
  assert.equal(projectInputSchema.safeParse({ name: 'Night\u0000Set' }).success, false);
  assert.equal(collectionInputSchema.safeParse({ name: 'Night set', $where: 'x' }).success, false);
  assert.equal(projectInputSchema.parse({ name: "Artist's set" }).name, "Artist's set");
  assert.equal(presetInputSchema.shape.collectionId.safeParse({ $ne: null }).success, false);
});
