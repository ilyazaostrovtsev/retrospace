import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { backup, DatabaseSync } from 'node:sqlite';
import { makeApp } from '../server/app.mjs';

const origin = 'http://retrospace.test';
const setup = 'test-bootstrap';
const password = 'test-password-123';

async function fixture(t, giphyPublicKey) {
  const dir = await mkdtemp(join(tmpdir(), 'retrospace-test-'));
  const dbPath = join(dir, 'retro.db');
  const app = await makeApp({ dbPath, origin, bootstrap: setup, giphyPublicKey });
  t.after(async () => { await app.close(); await rm(dir, { recursive: true, force: true }); });
  const call = (method, url, payload, cookie, requestOrigin = origin) => app.inject({
    method, url: '/api' + url, payload, headers: { origin: requestOrigin, ...(cookie ? { cookie } : {}) }
  });
  const expect = async (code, ...args) => {
    const response = await call(...args);
    assert.equal(response.statusCode, code, response.body);
    return response;
  };
  const cookie = (response) => response.headers['set-cookie'].split(';')[0];
  const register = (login, input) => expect(200, 'POST', '/register', { name: login, password, login, ...input });
  const owner = cookie(await register('owner', { setup }));
  const { id } = (await expect(201, 'POST', '/boards', { title: 'Спринт', template: 'classic' }, owner)).json();
  const path = '/boards/' + id;
  const change = (input, token = owner, status = 200) => expect(status, 'POST', path + '/change', input, token);
  const issue = async () => (await expect(200, 'POST', path + '/invite', {}, owner)).json().url.split('=')[1];
  return { app, dir, dbPath, call, expect, cookie, register, owner, id, path, change, issue };
}

test('регистрация, одноразовое приглашение, вход, выход и изоляция досок', async t => {
  const f = await fixture(t);
  await f.expect(403, 'POST', '/register', { name: 'other', login: 'other', password, setup });
  await f.expect(403, 'POST', '/logout', {}, f.owner, 'https://other.example');
  const invite = await f.issue();
  const member = f.cookie(await f.register('member', { invite }));
  await f.expect(403, 'POST', '/register', { name: 'later', login: 'later', password, invite });
  await f.expect(401, 'GET', f.path);
  await f.expect(403, 'POST', f.path + '/invite', {}, member);
  await f.expect(403, 'DELETE', f.path, undefined, member);
  const other = (await f.expect(201, 'POST', '/boards', { title: 'Другая', template: 'four' }, member)).json();
  await f.expect(404, 'GET', '/boards/' + other.id, undefined, f.owner);
  const second = await f.issue();
  await f.expect(200, 'POST', '/join', { invite: second }, member);
  await f.expect(404, 'POST', '/join', { invite: second }, member);
  await f.expect(401, 'POST', '/login', { login: 'member', password: 'bad' });
  const signedIn = f.cookie(await f.expect(200, 'POST', '/login', { login: 'member', password }));
  await f.expect(200, 'POST', '/logout', {}, signedIn);
  await f.expect(401, 'GET', f.path, undefined, signedIn);
});

test('WebSocket, параллельные карточки, приватность, голоса, таймер и история', async t => {
  const f = await fixture(t);
  const member = f.cookie(await f.register('member', { invite: await f.issue() }));
  let initial;
  const ws = await f.app.injectWS('/api/live/' + f.id, { headers:{ origin, cookie: member } }, {
    onInit:socket => { initial=once(socket,'message'); }
  });
  t.after(() => ws.terminate());
  assert.equal((await initial)[0].toString(), 'refresh');
  const refresh = once(ws, 'message');
  await f.change({ type:'privacy', hidden:true, anonymous:true });
  assert.equal((await refresh)[0].toString(), 'refresh');
  const [a] = await Promise.all([
    f.change({ type:'cardAdd', column:0, text:'Первая' }),
    f.change({ type:'cardAdd', column:1, text:'Вторая' }, member)
  ]);
  assert.equal(a.json().cards.length, 1);
  const card = a.json().cards[0].id;
  const before = (await f.expect(200, 'GET', f.path, undefined, member)).json();
  assert.deepEqual(before.cards.map(c => c.text), ['Вторая']);
  assert.ok(!JSON.stringify(before).includes('Первая'));
  await f.change({ type:'comment', id:card, text:'Привет' }, member, 409);
  await f.change({ type:'timer', seconds:30 }, member, 403);
  const timer = (await f.change({ type:'timer', seconds:30 })).json();
  assert.ok(timer.deadline - timer.now >= 29000);
  await f.change({ type:'stage', stage:'discuss' });
  await f.change({ type:'reaction', id:card, emoji:'👍' }, member);
  const discussed = (await f.change({ type:'comment', id:card, text:'Предложение' }, member)).json();
  assert.equal(discussed.cards.length, 2);
  assert.equal(discussed.cards[0].author, null);
  assert.equal(discussed.cards[0].comments[0].author, null);
  assert.equal(discussed.cards[0].reactions[0].count, 1);
  assert.ok(!Object.hasOwn(discussed.cards[0], 'by'));
  await f.change({ type:'budget', budget:1 });
  await f.change({ type:'stage', stage:'vote' });
  const vote = (await f.change({ type:'vote', id:card }, member)).json();
  assert.equal(vote.votesUsed, 1);
  assert.equal(vote.cards[0].votes, null);
  await f.change({ type:'vote', id:vote.cards[1].id }, member, 409);
  const results = (await f.change({ type:'stage', stage:'actions' })).json();
  assert.equal(results.cards[0].votes, 1);
  const action = (await f.change({ type:'actionAdd', text:'Убрать блокер', responsible:'Команда' })).json().actions[0];
  await f.change({ type:'actionToggle', id:action.id });
  const done = (await f.change({ type:'stage', stage:'done' })).json();
  assert.equal(done.actions[0].done, true);
  assert.ok(done.history.some(entry => entry.label === 'Добавлена договорённость'));
  assert.equal(done.deadline, null);
  await f.change({ type:'cardAdd', column:0, text:'Поздно' }, member, 409);
  ws.close();
  await once(ws,'close');
});

test('гостевой доступ ограничен доской, автор анонимен, закрытие ссылки отзывает сессии', async t => {
  const f = await fixture(t);
  const opened = (await f.change({ type:'public', enabled:true })).json();
  const link = { id:f.id, key:opened.publicKey };
  await f.expect(404,'POST','/guest',{ ...link, key:'0'.repeat(36) });
  const guest = f.cookie(await f.expect(200,'POST','/guest',link));
  const anonymous = (await f.change({ type:'cardAdd', column:0, text:'От гостя' },guest)).json();
  assert.equal(anonymous.own,false);
  assert.equal(anonymous.publicKey,null);
  assert.equal(anonymous.cards[0].author,null);
  assert.equal(anonymous.cards[0].mine,true);
  const other = (await f.expect(201,'POST','/boards',{title:'Другая',template:'classic'},f.owner)).json();
  await f.expect(401,'GET','/boards/'+other.id,undefined,guest);
  await f.change({type:'public',enabled:false},guest,403);
  await f.change({type:'columnAdd',name:'Новая',accent:'rose'},guest,403);
  await f.expect(401,'GET','/boards',undefined,guest);
  const reopened = f.cookie(await f.expect(200,'POST','/guest',link,guest));
  assert.equal(reopened,guest);
  assert.equal((await f.expect(200,'GET',f.path,undefined,guest)).json().cards[0].mine,true);
  const ws = await f.app.injectWS('/api/live/'+f.id,{ headers:{ origin,cookie:guest } });
  const closed = once(ws,'close');
  await f.change({type:'public',enabled:false});
  assert.equal((await closed)[0],1008);
  await f.expect(401,'GET',f.path,undefined,guest);
  await f.change({type:'public',enabled:true});
  await f.expect(404,'POST','/guest',link,guest);
});

test('колонки можно настраивать на старой доске и удалять с переносом карточек', async t => {
  const f = await fixture(t);
  const previous = (await f.expect(200,'GET',f.path,undefined,f.owner)).json();
  assert.equal(previous.accents.length,previous.columns.length);
  const added = (await f.change({type:'columnAdd',name:'Идеи',accent:'rose'})).json();
  const last = added.columns.length-1;
  assert.equal(added.columns[last],'Идеи');
  assert.equal(added.accents[last],'rose');
  await f.change({type:'columnEdit',column:last,name:'Эксперименты',accent:'amber'});
  await f.change({type:'cardAdd',column:1,text:'Перенести'});
  await f.change({type:'cardAdd',column:last,text:'Оставить'});
  await f.change({type:'columnRemove',column:1,destination:1},f.owner,400);
  const moved = (await f.change({type:'columnRemove',column:1,destination:last})).json();
  assert.equal(moved.columns[last-1],'Эксперименты');
  assert.equal(moved.accents[last-1],'amber');
  assert.deepEqual(moved.cards.map(c=>c.column),[last-1,last-1]);
  await f.change({type:'cardAdd',column:1,columnVersion:previous.columnVersion,text:'Устаревший выбор'},f.owner,409);
});

test('онлайн-копия SQLite содержит данные из WAL и проходит проверку целостности', async t => {
  const f = await fixture(t);
  const source = new DatabaseSync(f.dbPath);
  const copy = join(f.dir, 'backup.db');
  try {
    assert.equal(source.prepare('PRAGMA journal_mode').get().journal_mode, 'wal');
    await backup(source, copy);
  } finally { source.close(); }
  const restored = new DatabaseSync(copy, { readOnly:true });
  try {
    assert.equal(restored.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
    assert.equal(restored.prepare('SELECT count(*) AS n FROM boards').get().n, 1);
    assert.equal(restored.prepare('SELECT count(*) AS n FROM users').get().n, 1);
  } finally { restored.close(); }
});

test('выборочная копия сохраняет порядок и цвета, проверяет версию и перенумеровывает карточки', async t => {
  const f = await fixture(t);
  const read = async path => (await f.expect(200,'GET',path,undefined,f.owner)).json();
  await f.change({type:'columnEdit',column:2,name:'Дальше',accent:'#fa47cd'});
  await f.change({type:'cardAdd',column:1,text:'Пропустить'});
  await f.change({type:'cardAdd',column:2,text:'Оставить'});
  const source = await read(f.path);
  const copy = async (options,status=201) => {
    const response = await f.expect(status,'POST',f.path+'/copy',{
      title:'Копия', content:true, sourceColumns:source.columns, columnVersion:source.columnVersion, ...options
    },f.owner);
    if(status===201) return read('/boards/'+response.json().id);
  };
  for (const columnIndices of [[],[1,1],[-1],[3],['1']]) await copy({columnIndices},400);
  const board = await copy({columnIndices:[2,0]});
  assert.deepEqual(board.columns,[source.columns[0],'Дальше']);
  assert.deepEqual(board.accents,[source.accents[0],'#fa47cd']);
  assert.deepEqual(board.cards.map(c=>[c.column,c.text]),[[1,'Оставить']]);
  assert.deepEqual((await copy({columnIndices:[2],content:false})).cards,[]);
  assert.equal((await copy({})).cards.length,2);
  assert.equal((await read(f.path)).cards.length,2);
  await f.change({type:'columnMove',column:2,destination:0,columnVersion:source.columnVersion});
  await copy({columnIndices:[2]},409);
});

test('участник и гость удаляют свои карточки, но не чужие', async t => {
  const f = await fixture(t);
  const member = f.cookie(await f.register('member',{invite:await f.issue()}));
  const {publicKey} = (await f.change({type:'public',enabled:true})).json();
  const guest = f.cookie(await f.expect(200,'POST','/guest',{id:f.id,key:publicKey}));
  const add = async token => (await f.change({type:'cardAdd',column:0,text:'Моя'},token)).json().cards.at(-1).id;
  const remove = (id,token,status=200) => f.change({type:'cardRemove',id},token,status);
  const first = await add(member);
  await remove(first,guest,404);
  assert.deepEqual((await remove(first,member)).json().cards,[]);
  const second = await add(member);
  const third = await add(guest);
  await f.change({type:'stage',stage:'discuss'});
  await remove(second,guest,403);
  await remove(third,member,403);
  await remove(second,member);
  assert.deepEqual((await remove(third,guest)).json().cards,[]);
});

test('shared scenes, private GIF cards and grouped comments', async t => {
  const f = await fixture(t);
  const member = f.cookie(await f.register('member',{invite:await f.issue()}));
  await f.change({type:'background',scene:'orbit'},member,403);
  await f.change({type:'background',scene:'../other'},f.owner,400);
  const scene = (await f.change({type:'background',scene:'orbit'})).json().background;
  assert.equal(scene.name,'orbit');
  await f.expect(403,'POST',f.path+'/background',{},member);
  await f.expect(400,'POST',f.path+'/background',{},f.owner);
  const add = {type:'cardAdd',column:0,text:'',gif:'love'};
  for (const gif of ['', 'https://example.com/a.gif','https://media.tenor.com/a.svg','http://media.giphy.com/a.gif']) {
    await f.change({...add,gif},member,400);
  }
  const first=(await f.change(add,member)).json().cards[0];
  const second=(await f.change({...add,text:'Hello',gif:'wow'})).json();
  assert.equal(second.cards.length,1);
  assert.equal(second.background.name,'orbit');
  const id=second.cards[0].id;
  await f.change({type:'stage',stage:'discuss'});
  const gif='https://media.tenor.com/sample.gif';
  const sent=(await f.change({type:'comment',id:first.id,text:'',gif},member)).json();
  assert.equal(sent.cards.find(c=>c.id===first.id).comments[0].mine,true);
  const group=(await f.change({type:'cardMerge',id,source:first.id})).json().cards[0];
  assert.equal(group.merged[0].gif,'love');
  assert.equal(group.comments[0].gif,gif);
  assert.equal(group.comments[0].mine,false);
  await f.change({type:'cardSplit',id});
  const edited=(await f.change({type:'cardEdit',column:0,id:first.id,text:'Updated',gif:''},member)).json();
  assert.ok(!edited.cards.find(c=>c.id===first.id).gif);
  assert.equal((await f.change({type:'background',scene:null})).json().background,null);
});

test('GIPHY client configuration is available on an authorized board only', async t => {
  const f = await fixture(t,'public-fixture');
  const board = await f.expect(200,'GET',f.path,undefined,f.owner);
  assert.equal(board.json().giphyPublicKey,'public-fixture');
  assert.match(board.headers['content-security-policy'],/connect-src [^;]*https:\/\/api\.giphy\.com/);
  const denied = await f.call('GET',f.path);
  assert.ok(denied.statusCode>=400);
  assert.ok(!denied.body.includes('public-fixture'));
  const list = await f.expect(200,'GET','/boards',undefined,f.owner);
  assert.ok(!list.body.includes('public-fixture'));
});

test('guest owns comment edits and moderators can delete across merged cards', async t => {
  const f = await fixture(t);
  const member = f.cookie(await f.register('member',{invite:await f.issue()}));
  const {publicKey,members} = (await f.change({type:'public',enabled:true})).json();
  const guest = f.cookie(await f.expect(200,'POST','/guest',{id:f.id,key:publicKey}));
  const source = (await f.change({type:'cardAdd',column:0,text:'A'})).json().cards[0].id;
  const id = (await f.change({type:'cardAdd',column:1,text:'B'})).json().cards[1].id;
  await f.change({type:'stage',stage:'discuss'});
  const add = async actor => (await f.change({type:'comment',id:source,text:'Hello',gif:'love'},actor)).json().cards[0].comments.at(-1).id;
  const commentId=await add(guest);
  const other=await add(f.owner);
  const edit={type:'commentEdit',id,commentId,text:'Edited',gif:'wow'};
  const remove={type:'commentRemove',id,commentId};
  await f.change(remove,guest,404);
  await f.change({type:'cardMerge',id,source});
  await f.change(remove,member,403);
  await f.change({...remove,commentId:other},guest,403);
  await f.change(edit,f.owner,403);
  await f.change({type:'facilitator',id:members[0].id,enabled:true});
  await f.change(edit,member,403);
  const result=(await f.change(edit,guest)).json().cards[0].comments[0];
  assert.equal(result.text,'Edited');
  assert.equal(result.gif,'wow');
  await f.change({...remove,commentId:other},member);
  await f.change({type:'cardSplit',id});
  await f.change({type:'stage',stage:'done'});
  await f.change({...edit,id:source},guest,409);
  const after=(await f.change({...remove,id:source},guest)).json();
  assert.deepEqual(after.cards.flatMap(c=>c.comments),[]);
});

test('guest animal avatars are distinct, stable across tabs and hidden in anonymous mode', async t => {
  const f=await fixture(t);
  const {publicKey}= (await f.change({type:'public',enabled:true})).json();
  const link={id:f.id,key:publicKey};
  const connect=cookie=>f.app.injectWS('/api/live/'+f.id,{headers:{origin,cookie}});
  const presence=async cookie=>(await f.expect(200,'GET',f.path,undefined,cookie)).json().online;
  const peers=[];
  try {
    let first;
    for(let i=0;i<20;i++){
      const cookie=f.cookie(await f.expect(200,'POST','/guest',link));
      first??=cookie;
      peers.push(await connect(cookie));
    }
    const online=await presence(f.owner);
    assert.equal(online.length,20);
    assert.equal(new Set(online.map(p=>p.animal)).size,20);
    assert.ok(online.every(p=>p.guest && p.animal));
    const reopened=f.cookie(await f.expect(200,'POST','/guest',link,first));
    peers.push(await connect(reopened));
    const own=await presence(reopened);
    assert.equal(own.length,20);
    assert.equal(own.find(p=>p.self).animal,online[0].animal);
    await f.change({type:'privacy',hidden:true,anonymous:true});
    const hidden=await presence(f.owner);
    assert.ok(hidden.every(p=>!('animal' in p) && !('guest' in p) && p.name==='Участник'));
  } finally {
    for(const ws of peers)ws.close();
  }
});

test('flight duration is shared across joins and pauses, and resets with the timer', async t=>{
  const f=await fixture(t);
  const member=f.cookie(await f.register('pilot',{invite:await f.issue()}));
  const read=async()=> (await f.expect(200,'GET',f.path,undefined,member)).json();
  assert.equal((await read()).timerDurationMs,null);
  await f.change({type:'timer',seconds:120});
  assert.equal((await read()).timerDurationMs,120000);
  const pause=(await f.change({type:'timerPause'})).json();
  assert.equal(pause.timerDurationMs,120000);
  assert.equal((await read()).pausedMs,pause.pausedMs);
  const resume=(await f.change({type:'timerResume'})).json();
  assert.equal(resume.timerDurationMs,120000);
  assert.ok(resume.deadline-resume.now<=pause.pausedMs);
  await f.change({type:'timer',seconds:0});
  assert.equal((await read()).timerDurationMs,null);
  await f.change({type:'timer',seconds:60});
  assert.equal((await read()).timerDurationMs,60000);
  await f.change({type:'stage',stage:'done'});
  assert.equal((await read()).timerDurationMs,null);
});
