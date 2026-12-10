import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBoard, mutate, snapshot } from '../server/board.mjs';

test('card groups sum engagement and restore the original cards on split', () => {
  const board = createBoard({ title:'Retro', template:'classic' });
  const apply = (input, user = 'owner') => mutate(board, input, user, 'owner');
  const view = (user = 'owner') => snapshot({ id:'b', owner:'owner', data:JSON.stringify(board) }, user, new Map());
  apply({ type:'cardAdd', column:0, text:'First' });
  apply({ type:'cardAdd', column:1, text:'Second' }, 'peer');
  const [first, second] = board.cards.map(card=>card.id);
  const merge = { type:'cardMerge', id:first, source:second };
  assert.throws(()=>apply(merge), { statusCode:409 });
  apply({ type:'privacy', hidden:false, anonymous:true });
  apply({ type:'stageConfig', enabledStages:[] });
  apply({ type:'budget', budget:2 });
  for (const id of [first, second]) {
    apply({ type:'vote', id }, 'peer');
    apply({ type:'reaction', id, emoji:'👍' }, 'peer');
  }
  apply({ type:'comment', id:second, text:'Original comment' }, 'peer');
  assert.throws(()=>apply(merge, 'peer'), { statusCode:403 });
  apply(merge);
  const grouped = view('peer');
  assert.equal(grouped.votesUsed, 2);
  assert.equal(grouped.cards.length, 1);
  assert.equal(grouped.cards[0].votes, 2);
  assert.equal(grouped.cards[0].ownVotes, 2);
  assert.equal(grouped.cards[0].reactions[0].count, 2);
  assert.deepEqual(grouped.cards[0].merged, [{ id:second, text:'Second', author:null }]);
  assert.equal(view('outsider').cards[0].comments.length, 1);
  apply({ type:'comment', id:first, text:'Group comment' });
  apply({ type:'privacy', hidden:true, anonymous:true });
  assert.equal(view('peer').cards.length, 0);
  apply({ type:'privacy', hidden:false, anonymous:true });
  apply({ type:'cardSplit', id:first });
  const restored = view();
  assert.deepEqual(restored.cards.map(card=>card.id), [first, second]);
  assert.deepEqual(restored.cards.map(card=>card.votes), [1, 1]);
  assert.deepEqual(restored.cards.map(card=>card.reactions[0].count), [1, 1]);
  assert.deepEqual(restored.cards.map(card=>card.comments[0].text), ['Group comment', 'Original comment']);
  apply(merge);
  apply({ type:'vote', id:first }, 'peer');
  apply({ type:'reaction', id:first, emoji:'👍' }, 'peer');
  apply({ type:'cardSplit', id:first });
  assert.deepEqual(view().cards.map(card=>card.votes), [0, 0]);
  assert.deepEqual(view().cards.map(card=>card.reactions[0].count), [0, 0]);
});
