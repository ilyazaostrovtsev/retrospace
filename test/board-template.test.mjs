import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBoard } from '../server/board.mjs';

test('a saved template applies only validated board configuration', () => {
  const settings = {
    accents: ['green', 'blue'], enabledStages: ['vote', 'discuss'], boardTheme: 'ocean',
    timerTone: 'loud', timerSound: true, defaultEmoji: '🎉', budget: 8, anonymous: true,
    archived: true, publicKey: 'old-link', deadline: 1000, facilitators: ['old-helper'],
    cards: [{ text:'Old card' }]
  };
  const draft = {title:'New board', template:'custom', columns:['Wins','Ideas'], settings};
  const board = createBoard(draft);
  assert.deepEqual(board.columns, ['Wins','Ideas']);
  assert.deepEqual(board.accents, settings.accents);
  assert.deepEqual(board.enabledStages, ['discuss','vote']);
  assert.equal(board.stage, 'discuss');
  assert.equal(board.hidden, false);
  assert.equal(board.boardTheme, 'ocean');
  assert.equal(board.timerTone, 'loud');
  assert.equal(board.timerSound, true);
  assert.equal(board.defaultEmoji, '🎉');
  assert.equal(board.budget, 8);
  assert.equal(board.anonymous, true);
  assert.deepEqual(board.cards, []);
  assert.deepEqual(board.actions, []);
  assert.deepEqual(board.history, []);
  assert.equal(board.deadline, null);
  assert.equal(board.archived, undefined);
  assert.equal(board.publicKey, undefined);
  assert.equal(board.facilitators, undefined);
  assert.throws(()=>createBoard({...draft,settings:{...settings,accents:['blue']}}), {statusCode:400});

  const palette = accents=>createBoard({...draft,settings:{...settings,accents}});
  assert.deepEqual(palette(['#4A9cf2','green']).accents,['#4A9cf2','green']);
  for (const bad of ['#fff','#zzzzzz','red','url(x)',null]) {
    assert.throws(()=>palette([bad,'green']),{statusCode:400});
  }
  const {settings: ignored, ...legacyDraft} = draft;
  const legacy = createBoard(legacyDraft);
  assert.equal(legacy.stage, 'collect');
  assert.equal(legacy.hidden, true);
  assert.equal(legacy.budget, 5);
});
