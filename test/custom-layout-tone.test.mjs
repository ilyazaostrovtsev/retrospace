import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBoard, mutate, snapshot } from '../server/board.mjs';
test('custom layout validation and shared tone',()=>{
 const b=createBoard({title:'Retro',template:'custom',columns:['First','Second']});
 assert.deepEqual(b.columns,['First','Second']);
 assert.throws(()=>createBoard({title:'Retro',template:'custom',columns:[]}));
 assert.throws(()=>mutate(b,{type:'timerTone',tone:'soft'},'guest','owner'),{statusCode:403});
 mutate(b,{type:'timerTone',tone:'soft'},'owner','owner');
 assert.equal(snapshot({id:'b',owner:'owner',data:JSON.stringify(b)},'guest',new Map()).timerTone,'soft');
 mutate(b,{type:'timerTone',tone:'loud'},'owner','owner');
 assert.equal(snapshot({id:'b',owner:'owner',data:JSON.stringify(b)},'guest',new Map()).timerTone,'loud');
 assert.throws(()=>mutate(b,{type:'timerTone',tone:'invalid'},'owner','owner'));
});
