import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBoard, mutate, snapshot } from '../server/board.mjs';

test('only the owner can reset votes, archive, or clear a board', () => {
  const board = createBoard({title:'Retro', template:'classic'});
  const apply = (input, actor = 'owner') => mutate(board, input, actor, 'owner');
  const view = () => snapshot({id:'b', owner:'owner', data:JSON.stringify(board)}, 'owner', new Map());
  assert.equal(view().archived, false);
  apply({type:'facilitator',id:'helper',enabled:true});
  apply({type:'cardAdd',column:0,text:'First'}, 'helper');
  apply({type:'cardAdd',column:1,text:'Second'});
  apply({type:'stage',stage:'vote'});
  for (const card of board.cards) apply({type:'vote',id:card.id});
  const [first, second] = board.cards;
  apply({type:'reaction',id:second.id,emoji:'👍'});
  apply({type:'cardMerge',id:first.id,source:second.id});
  apply({type:'stage',stage:'actions'});
  apply({type:'actionAdd',text:'Follow up',responsible:'Owner'});
  for (const operation of [{type:'resetVotes'}, {type:'archive',enabled:true}, {type:'clearCards'}]) {
    assert.throws(()=>apply(operation,'helper'), {statusCode:403});
  }
  apply({type:'stage',stage:'done'});
  assert.equal(view().cards[0].votes,2);
  apply({type:'resetVotes'});
  assert.equal(view().cards[0].votes,0);
  assert.equal(view().votesUsed,0);
  assert.equal(view().cards[0].reactions[0].count,1);
  apply({type:'archive',enabled:true});
  assert.equal(view().archived,true);
  assert.equal(view().cards.length,1);
  apply({type:'archive',enabled:false});
  assert.equal(view().archived,false);
  apply({type:'clearCards'});
  assert.equal(view().cards.length,0);
  assert.equal(view().actions.length,1);
  assert.equal(view().columns.length,3);
});

test('only the owner can clear history, including after the meeting ends', () => {
  const board = createBoard({title:'Retro',template:'classic'});
  const apply = (input, actor='owner') => mutate(board,input,actor,'owner');
  apply({type:'facilitator',id:'helper',enabled:true});
  apply({type:'cardAdd',column:0,text:'Keep'});
  apply({type:'stage',stage:'actions'});
  apply({type:'actionAdd',text:'Follow up',responsible:'Owner'});
  apply({type:'stage',stage:'done'});
  const before = structuredClone(board);
  assert.ok(before.history.length);
  for (const actor of ['member','helper']) {
    assert.throws(()=>apply({type:'clearHistory'},actor),{statusCode:403});
    assert.deepEqual(board,before);
  }
  apply({type:'clearHistory'});
  assert.deepEqual(board,{...before,history:[],revision:before.revision+1});
  apply({type:'actionToggle',id:board.actions[0].id});
  assert.equal(board.history.length,1);
});
