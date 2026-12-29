import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBoard, mutate, snapshot } from '../server/board.mjs';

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

test('holiday themes are shared by facilitators and persist in saved layouts', () => {
  const board=createBoard({title:'Winter',template:'classic'});
  for(const theme of ['frost','pine','ginger','midnight']){
    const change={type:'boardTheme',theme};
    assert.throws(()=>mutate(board,change,'guest','owner'),{statusCode:403});
    mutate(board,change,'owner','owner');
    const view=snapshot({id:'b',owner:'owner',data:JSON.stringify(board)},'guest',new Map());
    assert.equal(view.boardTheme,theme);
    const copy=createBoard({title:'Next',template:'custom',columns:board.columns,settings:view});
    assert.equal(copy.boardTheme,theme);
  }
  mutate(board,{type:'boardTheme',theme:null},'owner','owner');
  assert.equal(board.boardTheme,null);
});
