import animals from './animals.json' with {type:'json'};
import media from './media.json' with {type:'json'};
import Fastify from 'fastify';
import websocket from '@fastify/websocket';
import serveStatic from '@fastify/static';
import { createHash, randomBytes, randomInt, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { promisify } from 'node:util';
import { openDb, transaction } from './db.mjs';
import { accents, templates, snapshot, mutate, createBoard, fail, string } from './board.mjs';

const derive = promisify(scrypt);
const hash = (value) => createHash('sha256').update(value).digest('hex');
const secret = () => randomBytes(32).toString('base64url');
const day = 86_400_000;
const dummySalt = randomBytes(16).toString('hex');

export async function makeApp({ dbPath, origin, bootstrap, staticDir, giphyPublicKey, logger = false }) {
  const secure = new URL(origin).protocol === 'https:';
  const liveOrigin = origin.replace(/^http/, 'ws');
  const cookie = (value, days, name = 'retrospace') => `${name}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${days * 86400}${secure ? '; Secure' : ''}`;
  const db = openDb(dbPath);
  const app = Fastify({ logger, bodyLimit: 16000, trustProxy: '127.0.0.1' });
  const sockets = new Set();
  const attempts = new Map();
  const uploads = new Map();
  let activePasswords = 0;
  await app.register(websocket, { options: { maxPayload: 512 } });

  const userByToken = db.prepare(`SELECT u.id, u.name, s.expires FROM sessions s
    JOIN users u ON u.id = s.user WHERE s.token = ? AND s.expires > ?`);
  const queryBoard = db.prepare(`SELECT b.* FROM boards b JOIN members m ON m.board = b.id
    WHERE b.id = ? AND m.user = ?`);
  const namesByBoard = db.prepare('SELECT u.id,u.name FROM users u JOIN members m ON u.id=m.user WHERE m.board=?');
  const getInvite = db.prepare('SELECT board FROM invites WHERE token=? AND expires>?');
  const tokenOf = (request) => (request.headers.cookie ?? '').match(/(?:^|;\s*)retrospace=([\w-]{43})(?:;|$)/)?.[1];
  const guestTokenOf = (request) => (request.headers.cookie ?? '').match(/(?:^|;\s*)retrospace_guest=([\w-]{43})(?:;|$)/)?.[1];
  const session = (token) => token && userByToken.get(hash(token), Date.now());
  const guestSession = db.prepare('SELECT id FROM guests WHERE token=? AND board=? AND expires>?');
  const canBootstrap = () => Boolean(bootstrap) && !db.prepare('SELECT 1 FROM users LIMIT 1').get();
  const requiredUser = (request) => {
    const user = session(tokenOf(request));
    if (!user) throw fail(401, 'Войдите в аккаунт');
    return user;
  };
  const boardFor = (id, user) => {
    const row = queryBoard.get(id, user);
    if (!row) throw fail(404, 'Доска не найдена');
    return row;
  };
  const access = (request, id) => {
    const token = tokenOf(request);
    const user = session(token);
    const memberBoard = user && queryBoard.get(id, user.id);
    if (memberBoard) return { user: user.id, row: memberBoard, token, guest: false };
    const guestToken = guestTokenOf(request);
    const guest = guestToken && guestSession.get(hash(guestToken), id, Date.now());
    const row = guest && db.prepare('SELECT * FROM boards WHERE id=?').get(id);
    if (row && JSON.parse(row.data).publicKey) return { user: guest.id, row, token: guestToken, guest: true };
    throw fail(user ? 404 : 401, user ? 'Доска не найдена' : 'Войдите или откройте ссылку гостевого доступа');
  };
  const canListen = (peer) => peer.guest
    ? Boolean(guestSession.get(hash(peer.token), peer.board, Date.now()))
    : Boolean(session(peer.token) && queryBoard.get(peer.board, peer.user));
  const animalIds = Object.keys(animals);
  const guestAvatar = (board,token,user) => {
    const saved = db.prepare('SELECT animal FROM guest_avatars WHERE board=? AND token=? AND guest=?').get(board,token,user);
    if(saved && animalIds.includes(saved.animal))return saved.animal;

    const active = new Set([...sockets].filter(p=>p.board===board && p.guest).map(p=>p.animal));
    const counts = new Map(db.prepare('SELECT animal,count(*) AS n FROM guest_avatars WHERE board=? GROUP BY animal')
      .all(board).map(row=>[row.animal,row.n]));
    const free = animalIds.filter(id=>!active.has(id));
    const pool = free.length ? free : animalIds;
    const min = Math.min(...pool.map(id=>counts.get(id)??0));
    const choices = pool.filter(id=>(counts.get(id)??0)===min);
    const animal = choices[randomInt(choices.length)];
    db.prepare('INSERT OR REPLACE INTO guest_avatars (board,token,guest,animal) VALUES (?,?,?,?)')
      .run(board,token,user,animal);
    return animal;
  };
  const view = (row, user) => {
    const names = new Map(namesByBoard.all(row.id).map(u => [u.id, u.name]));
    const state = snapshot(row, user, names);
    const online = new Map();
    for(const peer of sockets) {
      if(peer.board===row.id && peer.ws.readyState===1 && canListen(peer)) online.set(peer.user,peer);
    }
    return {...state,giphyPublicKey,online:[...online.values()].map((peer,index)=>({
      id:state.anonymous?String(index):peer.user,
      name:state.anonymous?'Участник':names.get(peer.user)??'Гость',
      self:peer.user===user,
      ...(!state.anonymous && peer.guest ? {guest:true,animal:peer.animal} : {})
    }))};
  };
  const payload = (request) => {
    if (!request.body || typeof request.body !== 'object' || Array.isArray(request.body)) throw fail(400, 'Ожидаются данные формы');
    return request.body;
  };
  const notify = (id) => {
    for (const peer of sockets) {
      if (peer.board !== id || peer.ws.readyState !== 1) continue;
      if (!canListen(peer)) peer.ws.close(1008);
      else if (peer.ws.bufferedAmount > 8192) peer.ws.terminate();
      else peer.ws.send('refresh');
    }
  };
  const cleanup = setInterval(() => {
    db.prepare('DELETE FROM sessions WHERE expires<=?').run(Date.now());
    db.prepare('DELETE FROM invites WHERE expires<=?').run(Date.now());
    db.prepare('DELETE FROM guests WHERE expires<=?').run(Date.now());
    for (const [key,entry] of uploads) if(entry.until<=Date.now()) uploads.delete(key);
    for (const [ip, entry] of attempts) if (entry.until <= Date.now()) attempts.delete(ip);
    for (const peer of sockets) {
      if (!canListen(peer) || !peer.alive) peer.ws.terminate();
      else {
        peer.alive = false;
        peer.ws.ping();
      }
    }
  }, 25000);
  cleanup.unref();
  app.addHook('preClose', async () => {
    clearInterval(cleanup);
    for (const peer of sockets) peer.ws.terminate();
  });
  app.addHook('onClose', async () => db.close());
  app.addHook('onRequest', async (request, reply) => {
    reply.header('X-Content-Type-Options', 'nosniff')
      .header('Referrer-Policy', 'no-referrer')
      .header('Content-Security-Policy', `default-src 'self'; img-src 'self' ${media.hosts.map(host=>'https://'+host).join(' ')}; connect-src 'self' https://api.giphy.com ${liveOrigin}; style-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'`);
    if (request.url.startsWith('/api/')) reply.header('Cache-Control', 'no-store');
    if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method) && request.headers.origin !== origin) {
      throw fail(403, 'Недопустимый источник запроса');
    }
  });
  app.setErrorHandler((error, request, reply) => {
    const status = error.statusCode ?? 500;
    if (status >= 500) request.log.error(error);
    reply.code(status).send({ message: status >= 500 ? 'Внутренняя ошибка сервера' : error.message });
  });

  function limit(request, guest = false) {
    const ip = (guest ? 'guest:' : 'auth:') + request.ip;
    const now = Date.now();
    const previous = attempts.get(ip);
    const entry = previous && previous.until > now ? previous : { count: 0, until: now + 60000 };
    if (entry.count >= (guest ? 60 : 12) || (!guest && activePasswords >= 2) ||
        (!attempts.has(ip) && attempts.size >= 4096)) {
      throw fail(429, 'Слишком много попыток. Попробуйте через минуту.');
    }
    entry.count++;
    attempts.set(ip, entry);
  }
  async function passwordHash(password, salt) {
    activePasswords++;
    try {
      return (await derive(password, salt, 64)).toString('hex');
    } finally {
      activePasswords--;
    }
  }
  function signIn(reply, user) {
    const raw = secret();
    db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(hash(raw), user.id, Date.now() + 14 * day);
    reply.header('Set-Cookie', cookie(raw, 14));
    return { id: user.id, name: user.name };
  }
  function validLogin(value) {
    const login = string(value, 64).toLowerCase();
    if (!/^[a-z0-9._-]{3,64}$/.test(login)) throw fail(400, 'Логин: от 3 до 64 латинских букв, цифр, точек, дефисов или подчёркиваний');
    return login;
  }

  app.get('/api/health', async () => ({ status: 'ok', database: db.prepare('SELECT 1 AS ok').get().ok }));
  app.get('/api/me', async (request) => {
    const user = session(tokenOf(request));
    return { user: user ? { id: user.id, name: user.name } : null, setup: canBootstrap() };
  });
  app.post('/api/register', async (request, reply) => {
    limit(request);
    const input = payload(request);
    const login = validLogin(input.login);
    const name = string(input.name, 80);
    if (typeof input.password !== 'string' || input.password.length < 12 || input.password.length > 128) {
      throw fail(400, 'Пароль должен содержать от 12 до 128 символов');
    }
    const inviteHash = typeof input.invite === 'string' && input.invite.length === 43 ? hash(input.invite) : '';
    const setupAllowed = () => typeof input.setup === 'string' && canBootstrap() &&
      timingSafeEqual(Buffer.from(hash(input.setup)), Buffer.from(hash(bootstrap)));
    if (!setupAllowed() && !getInvite.get(inviteHash, Date.now())) throw fail(403, 'Нужен действующий код настройки или приглашение');
    const salt = randomBytes(16).toString('hex');
    const password = salt + ':' + await passwordHash(input.password, salt);
    const user = { id: randomUUID(), name };
    return transaction(db, () => {
      const invite = getInvite.get(inviteHash, Date.now());
      if (!setupAllowed() && !invite) throw fail(403, 'Приглашение уже использовано или истекло');
      if (db.prepare('SELECT 1 FROM users WHERE login=?').get(login)) throw fail(409, 'Логин уже занят');
      db.prepare('INSERT INTO users VALUES (?,?,?,?)').run(user.id, login, name, password);
      if (invite) {
        db.prepare('INSERT INTO members VALUES (?,?)').run(invite.board, user.id);
        db.prepare('DELETE FROM invites WHERE token=?').run(inviteHash);
      }
      return signIn(reply, user);
    });
  });
  app.post('/api/login', async (request, reply) => {
    limit(request);
    const input = payload(request);
    const login = validLogin(input.login);
    if (typeof input.password !== 'string' || input.password.length > 128) throw fail(400, 'Проверьте пароль');
    const user = db.prepare('SELECT * FROM users WHERE login=?').get(login);
    const [salt, expected] = user?.password.split(':') ?? [dummySalt, '0'.repeat(128)];
    const candidate = await passwordHash(input.password, salt);
    if (!timingSafeEqual(Buffer.from(candidate, 'hex'), Buffer.from(expected, 'hex')) || !user) throw fail(401, 'Неверный логин или пароль');
    return signIn(reply, user);
  });
  app.post('/api/logout', async (request, reply) => {
    const raw = tokenOf(request);
    if (raw) {
      db.prepare('DELETE FROM sessions WHERE token=?').run(hash(raw));
      for (const peer of sockets) if (peer.token === raw) peer.ws.close(1008);
    }
    reply.header('Set-Cookie', cookie('', 0));
    return { ok: true };
  });
  app.get('/api/templates', async () => templates);
  app.get('/api/boards', async (request) => {
    const user = requiredUser(request);
    return db.prepare('SELECT b.* FROM boards b JOIN members m ON m.board=b.id WHERE m.user=? ORDER BY b.rowid DESC')
      .all(user.id).map(row => {
        const { title, stage, archived, columns, columnVersion = 0 } = JSON.parse(row.data);
        return { id: row.id, title, stage, columns, columnVersion, own: row.owner === user.id, archived: archived === true };
      });
  });
  app.post('/api/boards', async (request, reply) => {
    const user = requiredUser(request);
    const board = createBoard(payload(request));
    const id = randomUUID();
    transaction(db, () => {
      db.prepare('INSERT INTO boards VALUES (?,?,?)').run(id, user.id, JSON.stringify(board));
      db.prepare('INSERT INTO members VALUES (?,?)').run(id, user.id);
    });
    return reply.code(201).send({ id });
  });
  app.post('/api/boards/:id/copy', async (request, reply) => {
    const user = requiredUser(request);
    const input = payload(request);
    const row = boardFor(request.params.id, user.id);
    if (row.owner !== user.id) throw fail(403, 'Копировать доску может ведущий');
    if (typeof input.content !== 'boolean') throw fail(400, 'Выберите тип копирования');
    const source = JSON.parse(row.data);
    const selected = input.columnIndices;
    if (selected !== undefined) {
      if (!Array.isArray(selected) || !selected.length || selected.length > source.columns.length ||
          selected.some(i=>!Number.isInteger(i) || i<0 || i>=source.columns.length) ||
          new Set(selected).size !== selected.length) throw fail(400, 'Выберите хотя бы одну колонку');
      if (input.columnVersion !== (source.columnVersion ?? 0) ||
          selected.some(i=>input.sourceColumns?.[i] !== source.columns[i])) {
        throw fail(409, 'Колонки изменились. Обновите страницу и повторите выбор.');
      }
    }
    const indices = source.columns.map((_,i)=>i).filter(i=>!selected || selected.includes(i));
    const board = createBoard({title:input.title,template:'custom',columns:indices.map(i=>source.columns[i])});
    board.accents = indices.map(i=>source.accents?.[i] ?? accents[i % accents.length]);
    for (const key of ['background','defaultEmoji','enabledStages','boardTheme','timerTone','timerSound','budget','anonymous']) {
      if (source[key] !== undefined) board[key] = source[key];
    }
    board.stage = board.enabledStages?.[0] ?? 'collect';
    board.hidden = input.content ? false : board.stage === 'collect';
    if (input.content) {
      const copyCard = ({merged, ...card}, column) => ({
        ...card, column, id:randomUUID(), by:user.id, voters:[], reactions:{},
        comments:card.comments.map(comment=>({...comment,id:randomUUID()})),
        ...(merged?.length ? {merged:merged.map(part=>copyCard(part,column))} : {})
      });
      board.cards = source.cards.filter(card=>indices.includes(card.column))
        .map(card=>copyCard(card,indices.indexOf(card.column)));
      if (!selected) board.actions = source.actions.map(a=>({...a,id:randomUUID()}));
    }
    const id = randomUUID();
    transaction(db, () => {
      db.prepare('INSERT INTO boards VALUES (?,?,?)').run(id,user.id,JSON.stringify(board));
      db.prepare('INSERT INTO members VALUES (?,?)').run(id,user.id);
      if (board.background?.version) db.prepare('INSERT INTO backgrounds SELECT ?,image FROM backgrounds WHERE board=?').run(id,row.id);
    });
    return reply.code(201).send({id});
  });
  app.get('/api/boards/:id', async (request) => {
    const { row, user } = access(request, request.params.id);
    return view(row, user);
  });
  app.get('/api/boards/:id/background', async (request,reply)=>{
    const {row} = access(request,request.params.id);
    const data = db.prepare('SELECT image FROM backgrounds WHERE board=?').get(row.id);
    if(!data) throw fail(404,'Фон не найден');
    return reply.type('image/jpeg').send(Buffer.from(data.image));
  });

  // Existing HTTPS installations accept at most 32 KiB per request.
  app.post('/api/boards/:id/background',{bodyLimit:32000},async request=>{
    const {id} = request.params;
    const {row,user} = access(request,id);
    const board = JSON.parse(row.data);
    const {offset,chunk,last,hue,token} = payload(request);
    if(row.owner!==user && !board.facilitators?.includes(user)) throw fail(403,'Действие доступно ведущему');
    if(typeof token!=='string' || !/^[0-9a-f]{32}$/.test(token) || typeof last!=='boolean' || !Number.isInteger(offset) || offset<0 || typeof chunk!=='string' || !chunk.length ||
       chunk.length+offset>640000 || !/^[A-Za-z0-9+/]+=*$/.test(chunk) ||
       !Number.isInteger(hue) || hue<0 || hue>359) throw fail(400,'Недопустимое изображение');
    const key = id+':'+user+':'+token;
    const previous = offset===0 ? '' : uploads.get(key)?.data;
    if(previous?.length!==offset) throw fail(409,'Повторите загрузку');
    const data = previous+chunk;
    if(!last) {
      if(uploads.size>=40 && !uploads.has(key)) throw fail(429,'Повторите загрузку');
      uploads.set(key,{data,until:Date.now()+120000});
      return {offset:data.length};
    }
    uploads.delete(key);
    const image = Buffer.from(data,'base64');
    if(image.length<100 || image.readUInt16BE(0)!==0xffd8 ||
       image.readUInt16BE(image.length-2)!==0xffd9) throw fail(400,'Недопустимое изображение');
    mutate(board,{type:'background',scene:null},user,row.owner);
    board.background = {version:randomUUID(),hue};
    row.data = JSON.stringify(board);
    if(Buffer.byteLength(row.data)>1024*1024) throw fail(409,'Достигнут максимальный размер доски');
    transaction(db,()=>{
      db.prepare('INSERT OR REPLACE INTO backgrounds VALUES (?,?)').run(id,image);
      db.prepare('UPDATE boards SET data=? WHERE id=?').run(row.data,id);
    });
    notify(id);
    return view(row,user);
  });
  app.post('/api/boards/:id/change', async (request) => {
    const input = payload(request);
    const id = request.params.id;
    const state = transaction(db, () => {
      const { row, user } = access(request, id);
      const board = JSON.parse(row.data);
      if (input.type === 'facilitator' && !namesByBoard.all(id).some(m=>m.id===input.id && m.id!==row.owner)) throw fail(400, 'Выберите зарегистрированного участника');
      mutate(board, input, user, row.owner);
      row.data = JSON.stringify(board);
      if (Buffer.byteLength(row.data) > 1024 * 1024) throw fail(409, 'Достигнут максимальный размер доски');
      db.prepare('UPDATE boards SET data=? WHERE id=?').run(row.data, id);
      if (input.type === 'background') db.prepare('DELETE FROM backgrounds WHERE board=?').run(id);
      if (input.type === 'public' && !board.publicKey) db.prepare('DELETE FROM guests WHERE board=?').run(id);
      return view(row, user);
    });
    notify(id);
    return state;
  });
  app.post('/api/guest', async (request, reply) => {
    const { id, key } = payload(request);
    if (typeof id !== 'string' || typeof key !== 'string' || id.length !== 36 || key.length !== 36) {
      throw fail(404, 'Гостевая ссылка недействительна');
    }
    limit(request, true);
    const row = db.prepare('SELECT * FROM boards WHERE id=?').get(id);
    if (!row || JSON.parse(row.data).publicKey !== key) throw fail(404, 'Гостевая ссылка недействительна');
    const raw = guestTokenOf(request) ?? secret();
    const token = hash(raw);
    const now = Date.now();
    const current = guestSession.get(token, id, now);
    if (!current && db.prepare('SELECT count(*) AS n FROM guests WHERE board=? AND expires>?').get(id, now).n >= 300) {
      throw fail(429, 'Достигнут лимит гостей');
    }
    db.prepare(`INSERT INTO guests VALUES (?,?,?,?)
      ON CONFLICT(token, board) DO UPDATE SET id=excluded.id, expires=excluded.expires`)
      .run(token, current?.id ?? randomUUID(), id, now + 14 * day);
    reply.header('Set-Cookie', cookie(raw, 14, 'retrospace_guest'));
    return { id };
  });
  app.delete('/api/boards/:id', async (request) => {
    const user = requiredUser(request);
    const row = boardFor(request.params.id, user.id);
    if (row.owner !== user.id) throw fail(403, 'Удалить доску может ведущий');
    db.prepare('DELETE FROM boards WHERE id=?').run(row.id);
    notify(row.id);
    return { ok: true };
  });
  app.post('/api/boards/:id/invite', async (request) => {
    const user = requiredUser(request);
    const row = boardFor(request.params.id, user.id);
    if (row.owner !== user.id) throw fail(403, 'Приглашения создаёт ведущий');
    const token = secret();
    db.prepare('INSERT INTO invites VALUES (?,?,?)').run(hash(token), row.id, Date.now() + day);
    return { url: origin + '/#invite=' + token };
  });
  app.post('/api/join', async (request) => {
    const user = requiredUser(request);
    const token = string(payload(request).invite, 64);
    return transaction(db, () => {
      const invite = getInvite.get(hash(token), Date.now());
      if (!invite) throw fail(404, 'Приглашение использовано или истекло');
      db.prepare('INSERT OR IGNORE INTO members VALUES (?,?)').run(invite.board, user.id);
      db.prepare('DELETE FROM invites WHERE token=?').run(hash(token));
      return { id: invite.board };
    });
  });
  app.get('/api/live/:id', {
    websocket: true,
    preValidation: async (request) => {
      if (request.headers.origin !== origin) throw fail(403, 'Недопустимый источник');
      request.boardAccess = access(request, request.params.id);
      if (sockets.size >= 150) throw fail(503, 'Слишком много подключений');
    }
  }, (ws, request) => {
    const { token, user, guest } = request.boardAccess;
    const peer = { ws, token, user, guest, board: request.params.id, alive: true };
    if(guest) peer.animal=guestAvatar(peer.board,hash(token),user);
    sockets.add(peer);
    ws.on('close', () => { sockets.delete(peer); if (sockets.size) notify(peer.board); });
    ws.on('pong', () => { peer.alive = true; });
    ws.on('message', () => ws.close(1008));
    notify(peer.board);
  });
  if (staticDir && existsSync(resolve(staticDir, 'index.html'))) {
    await app.register(serveStatic, { root: resolve(staticDir), index: false });
    app.get('/', async (_, reply) => reply.header('Cache-Control', 'no-cache').sendFile('index.html'));
  }
  return app;
}
