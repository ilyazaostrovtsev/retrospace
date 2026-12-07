import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBoard, mutate } from '../server/board.mjs';
test('column move preserves cards and colors, rejects stale and unauthorized requests', () => {
  const b = createBoard({title:'Test',template:'classic'});
  mutate(b,{type:'cardAdd',column:0,text:'First'},'owner','owner');
  mutate(b,{type:'cardAdd',column:2,text:'Last'},'owner','owner');
  const original = [...b.columns];
  const move = {type:'columnMove',column:0,destination:2,columnVersion:0};
  assert.throws(()=>mutate(b,move,'guest','owner'),{statusCode:403});
  mutate(b,move,'owner','owner');
  assert.deepEqual(b.columns,[original[1],original[2],original[0]]);
  assert.deepEqual(b.accents,['green','blue','violet']);
  assert.deepEqual(b.cards.map(c=>c.column),[2,1]);
  assert.throws(()=>mutate(b,move,'owner','owner'),{statusCode:409});
});
