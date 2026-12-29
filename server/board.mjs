import media from './media.json' with {type:'json'};
import { randomUUID } from 'node:crypto';

export const templates = {
  classic: { label: 'Классика', columns: ['Что прошло хорошо', 'Что мешало', 'Что попробуем'] },
  stop: { label: 'Начать · Прекратить · Продолжить', columns: ['Начать', 'Прекратить', 'Продолжить'] },
  four: { label: '4L', columns: ['Понравилось', 'Научились', 'Не хватило', 'Хотелось бы'] }
};
const englishTemplateColumns = {
  classic: ['What went well', 'What got in the way', 'What to try'],
  stop: ['Start', 'Stop', 'Continue'],
  four: ['Liked', 'Learned', 'Lacked', 'Longed for']
};
const stages = ['collect', 'discuss', 'vote', 'actions', 'done'];
const emoji = ['👍', '💜', '🎉', '🌚', '😂', '🔥', '❤️', '👏', '🤔', '😢', '😡', '👎', '🚀', '👀', '💯', '🙌'];
export const accents = ['violet', 'green', 'blue', 'amber', 'rose'];
const validAccent = value => typeof value==='string' && (accents.includes(value) || /^#[0-9a-f]{6}$/i.test(value));
const boardThemes = ['light','dark','sunset','forest','ocean','twilight','sand','aurora','frost','pine','ginger','midnight'];
const timerTones = ['chime','soft','bell','loud'];
const validStages = value => Array.isArray(value) && value.every(stage=>stages.includes(stage)) && new Set(value).size === value.length;
export const fail = (statusCode, message) => Object.assign(new Error(message), { statusCode });
const demand = (yes, message = 'Недопустимое действие', status = 400) => {
  if (!yes) throw fail(status, message);
};
export function string(value, max) {
  demand(typeof value === 'string' && value.trim().length > 0 && value.trim().length <= max, 'Проверьте длину поля');
  return value.trim();
}
function message(input, max) {
  const gif = input.gif ?? '';
  demand(typeof gif === 'string' && gif.length <= 1024);
  if (gif && !Object.hasOwn(media.gifs,gif)) {
    const url = URL.canParse(gif) && new URL(gif);
    demand(url && url.origin === 'https://'+url.hostname && media.hosts.includes(url.hostname)
      && !url.username && !url.password && /\.gif$/i.test(url.pathname), 'Нужна прямая ссылка на GIF с GIPHY или Tenor');
  }
  const empty = typeof input.text==='string' && !input.text.trim();
  demand(!empty || gif,'Добавьте текст или GIF');
  const text = empty ? '' : string(input.text,max);
  return {text,gif:gif || null};
}

function scene(name) {
  if(name == null) return null;
  demand(typeof name==='string' && Object.hasOwn(media.scenes,name), 'Неизвестный фон');
  return {name,hue:media.scenes[name][1]};
}

export function createBoard(input) {
  demand(input.template === 'custom' || Object.hasOwn(templates, input.template), 'Выберите шаблон');
  if(input.template === 'custom') demand(Array.isArray(input.columns) && input.columns.length >= 1 && input.columns.length <= 12, 'От 1 до 12 колонок');
  const board = {
    title: string(input.title, 100), columns: input.template === 'custom' ? input.columns.map(c=>string(c,60)) : [...(input.locale === 'en' ? englishTemplateColumns[input.template] : templates[input.template].columns)],
    cards: [], actions: [], history: [], stage: 'collect', hidden: true, anonymous: false,
    deadline: null, timerDurationMs: null, budget: 5, revision: 0
  };
  if (input.settings === undefined) return board;
  const settings = input.settings;
  demand(input.template === 'custom' && settings && typeof settings === 'object' && !Array.isArray(settings));
  demand(Array.isArray(settings.accents) && settings.accents.length === board.columns.length &&
    settings.accents.every(validAccent), 'Выберите цвет колонки');
  demand(validStages(settings.enabledStages));
  demand(settings.boardTheme === null || boardThemes.includes(settings.boardTheme), 'Неизвестная тема');
  demand(timerTones.includes(settings.timerTone) && typeof settings.timerSound === 'boolean');
  demand(emoji.includes(settings.defaultEmoji), 'Выберите реакцию');
  demand(Number.isInteger(settings.budget) && settings.budget >= 1 && settings.budget <= 20);
  demand(typeof settings.anonymous === 'boolean');

  const enabledStages = stages.filter(stage=>settings.enabledStages.includes(stage));
  const stage = enabledStages[0] ?? 'collect';
  return {
    ...board, background:scene(settings.scene), enabledStages, stage, hidden: stage === 'collect',
    accents: [...settings.accents], boardTheme: settings.boardTheme, timerTone: settings.timerTone,
    timerSound: settings.timerSound, defaultEmoji: settings.defaultEmoji,
    budget: settings.budget, anonymous: settings.anonymous
  };
}

const partsOf = card => [card, ...(card.merged ?? [])];
const usedVotes = (board, user) => board.cards.flatMap(partsOf).filter(card => card.voters.includes(user)).length;
const canSeeCard = (board, card, user) => !board.hidden || partsOf(card).every(part => part.by === user);

export function snapshot(row, user, names, now = Date.now()) {
  const b = JSON.parse(row.data);
  const isOwner = row.owner === user;
  const own = isOwner || (b.facilitators ?? []).includes(user);
  const votesUsed = usedVotes(b, user);
  return {
    background:b.background ?? null, defaultEmoji: b.defaultEmoji ?? '👍', boardTheme: b.boardTheme ?? null, timerTone: b.timerTone ?? 'chime', timerSound: b.timerSound ?? false, enabledStages: b.enabledStages ?? stages, title: b.title, columns: b.columns, stage: b.stage, hidden: b.hidden, anonymous: b.anonymous,
    archived: b.archived === true, deadline: b.deadline, timerDurationMs: b.timerDurationMs ?? null, pausedMs: b.pausedMs ?? null, budget: b.budget, revision: b.revision, actions: b.actions, history: b.history,
    id: row.id, own, isOwner, members: isOwner ? [...names].filter(([id])=>id!==row.owner).map(([id,name])=>({id,name,facilitator:(b.facilitators??[]).includes(id)})) : [], now, votesUsed, columnVersion: b.columnVersion ?? 0,
    accents: b.columns.map((_, index) => b.accents?.[index] ?? accents[index % accents.length]),
    publicKey: own ? b.publicKey ?? null : null,
    cards: b.cards.filter(card => canSeeCard(b, card, user)).map(card => {
      const parts = partsOf(card);
      const voters = parts.flatMap(part => part.voters);
      return {
        id: card.id, text: card.text, ...(card.gif && {gif:card.gif}), column: card.column, mine: parts.every(part => part.by === user),
        author: b.anonymous ? null : names.get(card.by) ?? null, voted: voters.includes(user), ownVotes: voters.filter(id => id === user).length,
        votes: !b.hidden && (b.enabledStages?.length === 0 || ['actions', 'done'].includes(b.stage)) ? voters.length : null,
        merged: parts.slice(1).map(part => ({
          id: part.id, text: part.text, ...(part.gif && {gif:part.gif}), author: b.anonymous ? null : names.get(part.by) ?? null
        })),
        comments: parts.flatMap(part => part.comments).map(c => ({ id: c.id, mine: c.by === user, text: c.text, ...(c.gif && {gif:c.gif}), author: b.anonymous ? null : names.get(c.by) ?? null })),
        reactions: emoji.map(e => {
          const reactions = parts.flatMap(part => part.reactions[e] ?? []);
          return { emoji: e, count: reactions.length, mine: reactions.includes(user) };
        })
      };
    })
  };
}

export function mutate(b, input, user, owner, now = Date.now()) {
  const facilitator = () => demand((owner === user || (b.facilitators??[]).includes(user)), 'Действие доступно ведущему', 403);
  const column = () => {
    demand(input.columnVersion === undefined || input.columnVersion === (b.columnVersion ?? 0),
      'Колонки изменились. Проверьте выбор и повторите действие.', 409);
    demand(Number.isInteger(input.column) && input.column >= 0 && input.column < b.columns.length, 'Выберите колонку');
    return input.column;
  };
  const columnAccent = () => {
    demand(validAccent(input.accent), 'Выберите цвет колонки');
    b.accents ??= b.columns.map((_, index) => accents[index % accents.length]);
    return input.accent;
  };
  const visibleCard = () => {
    const card = b.cards.find(c => c.id === input.id);
    demand(card && canSeeCard(b, card, user), 'Карточка не найдена', 404);
    return card;
  };
  const editableCard = () => {
    const card = visibleCard();
    demand(partsOf(card).every(part => part.by === user) || owner === user || (b.facilitators??[]).includes(user), 'Редактировать может автор или ведущий', 403);
    return card;
  };
  const action = () => {
    const record = b.actions.find(a => a.id === input.id);
    demand(record, 'Договорённость не найдена', 404);
    return record;
  };
  let label;
  demand(b.stage !== 'done' || ['stageConfig', 'stage', 'actionToggle', 'actionEdit', 'actionRemove', 'settings', 'public', 'background', 'boardTheme', 'facilitator', 'defaultEmoji', 'resetVotes', 'archive', 'clearCards', 'clearHistory', 'commentRemove'].includes(input.type), 'Ретроспектива завершена', 409);
  switch (input.type) {
    case 'resetVotes':
      demand(owner === user, 'Действие доступно только владельцу доски', 403);
      for (const card of b.cards.flatMap(partsOf)) card.voters = [];
      label = 'Все голоса сброшены';
      break;
    case 'archive':
      demand(owner === user, 'Действие доступно только владельцу доски', 403);
      demand(typeof input.enabled === 'boolean');
      b.archived = input.enabled;
      label = b.archived ? 'Доска архивирована' : 'Доска возвращена из архива';
      break;
    case 'clearHistory':
      demand(owner === user, 'Действие доступно только владельцу доски', 403);
      b.history = [];
      break;
    case 'clearCards':
      demand(owner === user, 'Действие доступно только владельцу доски', 403);
      b.cards = [];
      label = 'Все карточки удалены';
      break;
    case 'stageConfig': {
      facilitator();
      demand(validStages(input.enabledStages));
      b.enabledStages = stages.filter(s => input.enabledStages.includes(s));
      if (!b.enabledStages.includes(b.stage)) {
        b.stage = b.enabledStages[0] ?? 'collect';
        if (b.stage !== 'collect') b.hidden = false;
        if (b.stage === 'done') { b.deadline = null; b.pausedMs = null; b.timerDurationMs = null; }
      }
      label = 'Изменены этапы встречи';
      break;
    }
    case 'settings':
      facilitator();
      b.title = string(input.title, 100);
      label = 'Изменено название';
      break;
    case 'public':
      facilitator();
      demand(typeof input.enabled === 'boolean');
      b.publicKey = input.enabled ? b.publicKey ?? randomUUID() : null;
      label = input.enabled ? 'Открыт доступ по ссылке' : 'Закрыт доступ по ссылке';
      break;
    case 'columnAdd': {
      facilitator();
      demand(b.columns.length < 12, 'Можно добавить до 12 колонок', 409);
      const accent = columnAccent();
      b.columns.push(string(input.name, 60));
      b.accents.push(accent);
      label = 'Добавлена колонка';
      break;
    }
    case 'columnEdit': {
      facilitator();
      const index = column();
      b.accents ??= b.columns.map((_, i) => accents[i % accents.length]);
      b.columns[index] = string(input.name, 60);
      b.accents[index] = columnAccent();
      label = 'Изменена колонка';
      break;
    }
    case 'columnMove': {
      facilitator();
      demand(input.columnVersion === (b.columnVersion ?? 0), 'Колонки изменились. Повторите действие.', 409);
      const from = column();
      const to = input.destination;
      demand(Number.isInteger(to) && to >= 0 && to < b.columns.length, 'Выберите позицию');
      if (from === to) break;
      const order = b.columns.map((_, i) => i);
      order.splice(to, 0, order.splice(from, 1)[0]);
      const colors = b.accents ?? b.columns.map((_, i) => accents[i % accents.length]);
      b.columns = order.map(i => b.columns[i]);
      b.accents = order.map(i => colors[i]);
      for (const card of b.cards) card.column = order.indexOf(card.column);
      b.columnVersion = (b.columnVersion ?? 0) + 1;
      label = 'Изменён порядок колонок';
      break;
    }
    case 'columnRemove': {
      facilitator();
      const index = column();
      demand(b.columns.length > 1, 'Оставьте хотя бы одну колонку', 409);
      const destination = input.destination;
      const occupied = b.cards.some(card => card.column === index);
      demand(!occupied || (Number.isInteger(destination) && destination >= 0 &&
        destination < b.columns.length && destination !== index), 'Выберите колонку для переноса карточек');
      for (const card of b.cards) {
        if (card.column === index) card.column = destination;
        if (card.column > index) card.column--;
      }
      b.accents ??= b.columns.map((_, i) => accents[i % accents.length]);
      b.columns.splice(index, 1);
      b.accents.splice(index, 1);
      b.columnVersion = (b.columnVersion ?? 0) + 1;
      label = 'Удалена колонка';
      break;
    }
    case 'stage': {
      facilitator();
      const next = stages.indexOf(input.stage);
      demand(next !== -1 && (b.enabledStages ?? stages).includes(input.stage), 'Неизвестный этап');
      if (next >= 1) b.hidden = false;
      if (next === 4) { b.deadline = null; b.pausedMs = null; b.timerDurationMs = null; }
      b.stage = input.stage;
      label = 'Изменён этап';
      break;
    }
    case 'privacy':
      facilitator();
      demand(b.stage === 'collect', 'Настройки видимости доступны на этапе сбора');
      demand(typeof input.hidden === 'boolean' && typeof input.anonymous === 'boolean');
      demand(!b.anonymous || input.anonymous || b.cards.length === 0, 'Анонимность нельзя отключить после добавления карточек', 409);
      b.hidden = input.hidden;
      b.anonymous = input.anonymous;
      label = 'Изменены настройки видимости';
      break;
    case 'defaultEmoji':
      facilitator();
      demand(emoji.includes(input.emoji), 'Выберите реакцию');
      b.defaultEmoji = input.emoji;
      label = 'Изменена основная реакция';
      break;
    case 'background':
      facilitator();
      b.background = scene(input.scene);
      label = 'Изменён фон доски';
      break;
    case 'boardTheme':
      facilitator();
      demand(input.theme === null || boardThemes.includes(input.theme), 'Неизвестная тема');
      b.boardTheme = input.theme;
      label = 'Изменено оформление доски';
      break;
    case 'timerTone':
      facilitator();
      demand(timerTones.includes(input.tone));
      b.timerTone = input.tone;
      label = 'Изменён сигнал таймера';
      break;
    case 'timerSound':
      facilitator();
      demand(typeof input.enabled === 'boolean');
      b.timerSound = input.enabled;
      label = input.enabled ? 'Включён звук таймера' : 'Выключен звук таймера';
      break;
    case 'timer':
      facilitator();
      demand(Number.isInteger(input.seconds) && input.seconds >= 0 && input.seconds <= 7200);
      b.pausedMs = null;
      b.timerDurationMs = input.seconds ? input.seconds * 1000 : null;
      b.deadline = b.timerDurationMs ? now + b.timerDurationMs : null;
      label = input.seconds ? 'Таймер запущен' : 'Таймер остановлен';
      break;
    case 'timerPause':
      facilitator();
      demand(b.deadline && b.deadline > now, 'Таймер не запущен', 409);
      b.pausedMs = b.deadline - now;
      b.deadline = null;
      label = 'Таймер на паузе';
      break;
    case 'timerResume':
      facilitator();
      demand(b.pausedMs > 0, 'Таймер не на паузе', 409);
      b.deadline = now + b.pausedMs;
      b.pausedMs = null;
      label = 'Таймер продолжен';
      break;
    case 'facilitator':
      demand(owner === user, 'Только владелец назначает ведущих', 403);
      demand(typeof input.id === 'string' && typeof input.enabled === 'boolean');
      b.facilitators = (b.facilitators ?? []).filter(id=>id!==input.id);
      if(input.enabled) b.facilitators.push(input.id);
      label = 'Изменены права ведущего';
      break;
    case 'budget':
      facilitator();
      demand(!b.cards.flatMap(partsOf).some(c => c.voters.length), 'Лимит можно изменить до первого голоса', 409);
      demand(Number.isInteger(input.budget) && input.budget >= 1 && input.budget <= 20);
      b.budget = input.budget;
      label = 'Изменён лимит голосов';
      break;
    case 'cardAdd':
      demand(b.enabledStages?.length === 0 || b.stage === 'collect', 'Карточки добавляются на этапе сбора', 409);
      demand(b.cards.flatMap(partsOf).length < 500, 'Достигнут лимит карточек', 409);
      b.cards.push({
        id: randomUUID(), ...message(input,2000), column: column(), by: user,
        comments: [], voters: [], reactions: Object.fromEntries(emoji.map(e => [e, []]))
      });
      label = 'Добавлена карточка';
      break;
    case 'cardMerge': {
      facilitator();
      demand(!b.hidden, 'Сначала откройте карточки', 409);
      const target = visibleCard();
      const source = b.cards.find(card => card.id === input.source);
      demand(source && source !== target, 'Выберите другую карточку', 409);
      const { merged, ...original } = source;
      target.merged = [...(target.merged ?? []), original, ...(merged ?? [])];
      b.cards = b.cards.filter(card => card !== source);
      label = 'Объединены карточки';
      break;
    }
    case 'cardSplit': {
      facilitator();
      demand(!b.hidden, 'Сначала откройте карточки', 409);
      const card = visibleCard();
      demand(card.merged?.length, 'Карточки уже разъединены', 409);
      b.cards.splice(b.cards.indexOf(card)+1, 0, ...card.merged.map(part => ({...part, column:card.column})));
      delete card.merged;
      label = 'Разъединены карточки';
      break;
    }
    case 'cardMove': {
      demand(b.enabledStages?.length === 0 || ['collect', 'discuss'].includes(b.stage), 'Перенос карточек закрыт', 409);
      const card = editableCard();
      card.column = column();
      label = 'Перенесена карточка';
      break;
    }
    case 'cardEdit': {
      demand(b.enabledStages?.length === 0 || ['collect', 'discuss'].includes(b.stage), 'Редактирование карточек закрыто', 409);
      const card = editableCard();
      Object.assign(card,message({text:input.text,gif:input.gif === undefined ? card.gif : input.gif},2000));
      card.column = column();
      label = 'Изменена карточка';
      break;
    }
    case 'cardRemove': {
      demand(b.enabledStages?.length === 0 || ['collect', 'discuss'].includes(b.stage), 'Удаление карточек закрыто', 409);
      const card = editableCard();
      b.cards = b.cards.filter(c => c.id !== card.id);
      label = 'Удалена карточка';
      break;
    }
    case 'commentEdit':
    case 'commentRemove': {
      demand(!b.hidden, 'Карточки ещё скрыты', 409);
      const part = partsOf(visibleCard()).find(part=>part.comments.some(c=>c.id===input.commentId));
      demand(part, 'Комментарий не найден', 404);
      const comment = part.comments.find(c=>c.id===input.commentId);
      if(input.type==='commentRemove') {
        if(comment.by!==user) facilitator();
        part.comments = part.comments.filter(c=>c!==comment);
        label = 'Удалён комментарий';
      } else {
        demand(comment.by===user, 'Редактировать комментарий может только автор', 403);
        Object.assign(comment,message({text:input.text,gif:input.gif===undefined ? comment.gif : input.gif},1000));
        label = 'Изменён комментарий';
      }
      break;
    }
    case 'comment': {
      demand(!b.hidden, 'Карточки ещё скрыты', 409);
      const card = visibleCard();
      demand(card.comments.length < 100, 'Достигнут лимит комментариев', 409);
      card.comments.push({ id: randomUUID(), ...message(input,1000), by: user });
      label = 'Добавлен комментарий';
      break;
    }
    case 'reaction': {
      demand(!b.hidden && emoji.includes(input.emoji));
      const card = visibleCard();
      const parts = partsOf(card);
      if (parts.some(part => part.reactions[input.emoji]?.includes(user))) {
        for (const part of parts) {
          if (part.reactions[input.emoji]) part.reactions[input.emoji] = part.reactions[input.emoji].filter(id => id !== user);
        }
      } else {
        (card.reactions[input.emoji] ??= []).push(user);
      }
      break;
    }
    case 'vote': {
      demand((b.enabledStages?.length === 0 || b.stage === 'vote') && !b.hidden, 'Голосование закрыто', 409);
      const card = visibleCard();
      const parts = partsOf(card);
      if (parts.some(part => part.voters.includes(user))) {
        for (const part of parts) part.voters = part.voters.filter(id => id !== user);
      } else {
        demand(usedVotes(b, user) < b.budget, 'Все голоса использованы', 409);
        card.voters.push(user);
      }
      break;
    }
    case 'actionAdd':
      facilitator();
      demand(b.enabledStages?.length === 0 || b.stage === 'actions', 'Откройте этап договорённостей', 409);
      demand(b.actions.length < 100, 'Достигнут лимит договорённостей', 409);
      b.actions.push({ id: randomUUID(), text: string(input.text, 500), responsible: string(input.responsible, 80), done: false });
      label = 'Добавлена договорённость';
      break;
    case 'actionEdit': {
      facilitator();
      const record = action();
      record.text = string(input.text, 500);
      record.responsible = string(input.responsible, 80);
      label = 'Изменена договорённость';
      break;
    }
    case 'actionRemove':
      facilitator();
      b.actions = b.actions.filter(a => a !== action());
      label = 'Удалена договорённость';
      break;
    case 'actionToggle': {
      facilitator();
      const record = action();
      record.done = !record.done;
      label = record.done ? 'Выполнена договорённость' : 'Договорённость открыта повторно';
      break;
    }
    default:
      throw fail(400, 'Неизвестное действие');
  }
  if (label && (!b.hidden || !input.type.startsWith('card'))) {
    b.history = [{ id: randomUUID(), label, at: now }, ...b.history].slice(0, 100);
  }
  b.revision++;
}
