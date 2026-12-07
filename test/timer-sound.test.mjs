import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBoard, mutate, snapshot } from '../server/board.mjs';
test('timer sound is shared and only the owner can change it', () => {
 const b=createBoard({title:'Test',template:'classic'});
 const view=user=>snapshot({id:'b',owner:'owner',data:JSON.stringify(b)},user,new Map());
 assert.equal(view('guest').timerSound,false);
 assert.throws(()=>mutate(b,{type:'timerSound',enabled:true},'guest','owner'),{statusCode:403});
 mutate(b,{type:'timerSound',enabled:true},'owner','owner');
 assert.equal(view('guest').timerSound,true);
 assert.equal(view('owner').timerSound,true);
 mutate(b,{type:'timerSound',enabled:false},'owner','owner');
 assert.equal(view('guest').timerSound,false);
});
