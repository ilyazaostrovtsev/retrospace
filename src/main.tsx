import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { LocaleProvider, useLocale } from './locale';
import { createRoot } from 'react-dom/client';
import type { FormEvent, ReactNode } from 'react';
import './style.css';
import './studio.css';

const stages = { collect:'Сбор', discuss:'Обсуждение', vote:'Голосование', actions:'Договорённости', done:'Завершено' };
const reactionOptions = ['👍','💜','🎉','🌚','😂','🔥','❤️','👏','🤔','😢','😡','👎','🚀','👀','💯','🙌'];
const accents = { violet:'Фиолетовый', green:'Зелёный', blue:'Синий', amber:'Янтарный', rose:'Розовый' };
type Stage = keyof typeof stages;
type TimerTone = 'chime'|'soft'|'bell'|'loud';
type User = { id:string; name:string };
type Summary = { id:string; title:string; stage:Stage; own:boolean };
type Card = {
  id:string; text:string; column:number; author:string|null; mine:boolean; voted:boolean; ownVotes?:number; votes:number|null;
  merged?:{id:string; text:string; author:string|null}[];
  comments:{id:string; text:string; author:string|null}[];
  reactions:{emoji:string; count:number; mine:boolean}[];
};
type Board = Summary & {
  defaultEmoji:string; boardTheme:string|null; timerTone:TimerTone; timerSound:boolean; enabledStages:Stage[]; columns:string[]; cards:Card[]; hidden:boolean; anonymous:boolean; deadline:number|null; pausedMs:number|null; isOwner:boolean; members:{id:string;name:string;facilitator:boolean}[];
  online?:{id:string;name:string;self?:boolean; guest?:boolean}[]; now:number; budget:number; votesUsed:number; revision:number;
  accents:(keyof typeof accents)[]; publicKey:string|null; columnVersion:number;
  actions:{id:string; text:string; responsible:string; done:boolean}[];
  history:{id:string; label:string; at:number}[];
};

class ApiError extends Error {
  constructor(public status:number, message:string) { super(message); }
}
async function api<T>(path:string, body?:object, method=body ? 'POST' : 'GET'):Promise<T> {
  const response = await fetch('/api' + path, {
    method, headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined
  });
  const result = await response.json();
  if (!response.ok) throw new ApiError(response.status, result.message || 'Ошибка запроса');
  return result;
}
const submit = (ev:FormEvent<HTMLFormElement>) => {
  ev.preventDefault();
  return Object.fromEntries(new FormData(ev.currentTarget));
};
const route = () => new URLSearchParams(location.hash.slice(1));
const errorText = (err:unknown) => err instanceof Error ? err.message : 'Произошла ошибка';

function Form({children, label, onSave, reset = false, compact = false, icon = '✓'}:{
  children?:ReactNode; label:string; onSave:(data:Record<string, FormDataEntryValue>)=>Promise<unknown>; reset?:boolean; compact?:boolean; icon?:ReactNode;
}) {
  const { t } = useLocale();
  const [busy, setBusy] = useState(false);
  const [error,setError] = useState('');
  async function save(ev:FormEvent<HTMLFormElement>) {
    const form = ev.currentTarget;
    const data = submit(ev);
    setBusy(true);
    setError('');
    try {
      await onSave(data);
      if (reset) form.reset();
    } catch (err) {
      setError(errorText(err));
    } finally { setBusy(false); }
  }
  return <form className={compact?"compact-edit-form":undefined} onSubmit={save}><fieldset disabled={busy}>{children}<button className="primary" title={label} aria-label={label}>{compact?icon:label}</button></fieldset>
    {error && <p className="error" role="alert">{t(error)}</p>}</form>;
}

const themes = [
  ['light','День','Чистый свет'],['dark','Ночь','Мягкий графит'],['sunset','Закат','Тёплая терракота'],['forest','Лес','Природный шалфей'],['ocean','Океан','Глубокая синева'],['twilight','Сумерки','Черника и лаванда'],['sand','Песок','Лён и кофе'],['aurora','Северное сияние','Изумруд и индиго']
] as const;
function StudioIcon({name}:{name:'star'|'grid'|'list'|'search'|'focus'|'density'|'settings'|'check'|'close'|'edit'}) {
  const paths={star:'m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9L12 3Z',grid:'M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h6v6h-6z',list:'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',search:'M20 20l-4-4M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z',focus:'M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5',density:'M4 6h16M4 12h16M4 18h16',settings:'M4 7h16M4 17h16M9 4v6m6 4v6',check:'m5 12 4 4L19 6',close:'m6 6 12 12M18 6 6 18',edit:'M12 20H4v-8L15 1l8 8-11 11ZM12 4l8 8'};
  return <svg className="studio-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]}/></svg>;
}
function App() {
  const { locale, setLocale, t } = useLocale();
  const nextLocale = locale==='en'?'ru':'en';
  const languageLabel = nextLocale==='en'?'Switch to English':'Переключить на русский';
  const [user,setUser] = useState<User|null|undefined>();
  const [setup,setSetup] = useState(false);
  const [error,setError] = useState('');
  const [params,setParams] = useState(route);
  const [theme,setTheme] = useState<string>(() => {const saved=localStorage.getItem('theme');return themes.some(t=>t[0]===saved)?saved!:'light';});
  const themeDialog=useRef<HTMLDialogElement>(null);
  const boardId = params.get('board');
  const invite = params.get('invite');
  const guest = params.get('guest');

  useEffect(() => {
    const onHash = () => setParams(route());
    addEventListener('hashchange', onHash);
    api<{user:User|null; setup:boolean}>('/me').then(info => {
      setUser(info.user);
      setSetup(info.setup);
    }).catch(err => setError(errorText(err)));
    return () => removeEventListener('hashchange', onHash);
  }, []);
  useEffect(() => {
    if(!document.documentElement.dataset.boardTheme) document.documentElement.dataset.theme = theme;
    localStorage.setItem('theme', theme);
  },[theme]);
  useEffect(() => {
    if (!guest) return;
    let active = true;
    const [id,key] = guest.split('.');
    setError('');
    api<{id:string}>('/guest',{id,key}).then(result=>{
      if (active) location.replace('#board='+result.id);
    }).catch(err=>{ if (active) setError(errorText(err)); });
    return ()=>{ active=false; };
  },[guest]);
  const [loginInstead,setLoginInstead] = useState(false);
  const register = !loginInstead && (setup || Boolean(invite));
  function signedOut() {
    setUser(null);
    setSetup(false);
    location.hash = '';
  }

  return <>
    <header className="top"><div className="top-inner">
      <a href="#" className="brand"><img className="brand-logo" src="/retrospace.svg" alt="" width="32" height="32"/> RetroSpace</a>
      <div className="tools">
        {user && <span className="user studio-user"><span className="studio-avatar" aria-hidden="true">{user.name.slice(0,1).toUpperCase()}</span>{user.name}</span>}
        <button className="theme-trigger" onClick={()=>themeDialog.current?.showModal()} aria-label={t("Выбрать тему")} title={t("Оформление")} aria-haspopup="dialog"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18h1.5a2 2 0 0 0 1.4-3.4 1.5 1.5 0 0 1 1.1-2.6H18a3 3 0 0 0 3-3 9 9 0 0 0-9-9Z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7" r="1"/><circle cx="15" cy="7.5" r="1"/></svg></button>
        <dialog ref={themeDialog} className="theme-dialog" aria-label={t("Оформление")} onClick={e=>{if(e.target===e.currentTarget)themeDialog.current?.close();}}><div className="theme-dialog-body"><header><div><h2>{t("Оформление")}</h2><p className="muted">{t("Выберите настроение рабочего пространства")}</p></div><button type="button" aria-label={t("Закрыть")} onClick={()=>themeDialog.current?.close()}>×</button></header><div className="theme-grid">{themes.map(([id,name,desc])=><button type="button" key={id} className="theme-choice" aria-pressed={theme===id} onClick={()=>setTheme(id)}><div className="theme-preview" data-palette={id}><div className="theme-preview-top"><span className="preview-brand"><img src="/retrospace.svg" alt=""/> RetroSpace</span><i/></div><div className="theme-preview-columns">{[0,1,2].map(n=><div key={n}><i/><b/><b/></div>)}</div></div><div className="theme-choice-label"><strong>{t(name)}</strong>{theme===id&&<span aria-hidden="true">✓</span>}</div><small>{t(desc)}</small></button>)}</div><p className="muted theme-note">{t("Личная тема сохраняется в браузере. На доске с общим оформлением действует тема ведущего.")}</p></div></dialog>
        {user && <button onClick={()=>void api('/logout',{}).then(signedOut).catch(err=>setError(errorText(err)))}>{t("Выйти")}</button>}
      </div>
    </div></header>
    <main className={boardId?'workspace':undefined}>
      {error && <p className="error" role="alert">{t(error)}</p>}
      {guest && <section className="auth panel"><h1>{t("Гостевой вход")}</h1>
        {error ? <a href="#" onClick={()=>setError('')}>{t("← На главную")}</a> : <p>{t("Открываем доску…")}</p>}
      </section>}
      {!guest && user === undefined && !error && <p>{t("Загрузка…")}</p>}
      {!guest && user === null && !boardId && <section className="auth panel">
        <h1>{register ? (setup?t("Первый аккаунт"):t("Присоединиться к команде")) : t("Вход в RetroSpace")}</h1>
        <Form key={String(register)} label={register?t("Создать аккаунт"):t("Войти")} onSave={async data=>{
          const account = await api<User>(register?'/register':'/login',{...data,invite:register?invite:null});
          setUser(account);
          setSetup(false);
          if (register && invite) location.hash = '';
        }}>
          {register && <label>{t("Имя")}<input name="name" required maxLength={80}/></label>}
          <label>{t("Логин")}<input name="login" required autoComplete="username" minLength={3} maxLength={64}/></label>
          <label>{t("Пароль")}<input name="password" type="password" autoComplete={register?'new-password':'current-password'} required minLength={register?12:undefined} maxLength={128}/></label>
          {register && setup && <label>{t("Код первичной настройки")}<input type="password" name="setup" required/></label>}
        </Form>
        {(invite || setup) && <button className="quiet" onClick={()=>setLoginInstead(!loginInstead)}>{register?t("У меня уже есть аккаунт"):t("Создать аккаунт")}</button>}
      </section>}
      {!guest && boardId && user !== undefined && <BoardPage key={boardId} id={boardId} onUnauthorized={signedOut}/>}
      {!guest && !boardId && user && (invite ? <section className="panel auth"><h1>{t("Приглашение на доску")}</h1>
        <Form label={t("Присоединиться")} onSave={async()=>{
          const {id} = await api<{id:string}>('/join',{invite});
          location.hash = 'board=' + id;
        }}/>
      </section> : <Dashboard/>)}
    </main><footer className="credit">RetroSpace · by I.Z.</footer>
    <button className="locale-toggle" type="button" aria-label={languageLabel} title={languageLabel}
      onClick={()=>setLocale(nextLocale)}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="1.6" aria-hidden="true">
        <circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>
      </svg>
      {nextLocale.toUpperCase()}
    </button>
  </>;
}

function Dashboard() {
  const { locale, t } = useLocale();
  const [query,setQuery]=useState('');
  const [view,setView]=useState(()=>localStorage.getItem('retrospace.boardView')==='list'?'list':'grid');
  const [favorites,setFavorites]=useState<string[]>(()=>{try{const value=JSON.parse(localStorage.getItem('retrospace.favorites')||'[]');return Array.isArray(value)?value.filter(x=>typeof x==='string'):[];}catch{return [];}});
  const searchRef=useRef<HTMLInputElement>(null);
  useEffect(()=>{localStorage.setItem('retrospace.boardView',view);},[view]);
  useEffect(()=>{localStorage.setItem('retrospace.favorites',JSON.stringify(favorites));},[favorites]);
  useEffect(()=>{const handler=(e:KeyboardEvent)=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'&&!document.querySelector('dialog[open]')){e.preventDefault();searchRef.current?.focus();}};window.addEventListener('keydown',handler);return()=>window.removeEventListener('keydown',handler);},[]);
  const [boards,setBoards] = useState<Summary[]>();
  const [editing,setEditing] = useState<string|null>(null);
  const [custom,setCustom] = useState<{id:string;label:string;columns:string[]}[]>(()=>{try{return JSON.parse(localStorage.getItem('retrospace.templates')||'[]')}catch{return []}});
  const saveTemplates=(items:typeof custom)=>{localStorage.setItem('retrospace.templates',JSON.stringify(items));setCustom(items);};
  const [templates,setTemplates] = useState<Record<string,{label:string}>>({});
  const [error,setError] = useState('');
  useEffect(()=>{
    Promise.all([api<Summary[]>('/boards'),api<typeof templates>('/templates')]).then(([list, options])=>{
      setBoards(list);
      setTemplates(options);
    }).catch(err=>setError(errorText(err)));
  },[]);
  const [mode,setMode]=useState<'board'|'templates'|'copy'|null>(null);
  const [copySource,setCopySource]=useState<Summary|null>(null);
  const [draft,setDraft]=useState<string[]>(['','']);
  const [templateId,setTemplateId]=useState<string|null>(null);
  const modal=useRef<HTMLDialogElement>(null);
  useEffect(()=>{if(mode&&!modal.current?.open)modal.current?.showModal();else if(!mode&&modal.current?.open)modal.current.close();},[mode]);
  const editTemplate=(t?:typeof custom[number])=>{setTemplateId(t?.id??null);setDraft(t?[...t.columns]:['','']);};
  return <div className="home-workspace">
    <div className="home-heading"><div><p className="eyebrow">{t("Рабочее пространство / Мои доски")}</p><h1>{t("Ретроспективы")}</h1><p className="muted">{boards?.length??0}{" "+t(locale==='en' && boards?.length===1?"доска":"досок")}</p></div><div className="home-tools"><button onClick={()=>{editTemplate();setMode('templates');}}>{t("Шаблоны")}</button><button className="primary" onClick={()=>setMode('board')}>{t("+ Новая доска")}</button></div></div>
    {error && <p className="error" role="alert">{t(error)}</p>}
    <div className="studio-dashboard-tools"><label className="studio-search"><StudioIcon name="search"/><input ref={searchRef} value={query} onChange={e=>setQuery(e.target.value)} placeholder={t("Найти доску…")} aria-label={t("Поиск досок")}/><kbd>Ctrl K</kbd></label><div className="studio-view-switch"><button type="button" aria-label={t("Сетка")} aria-pressed={view==='grid'} onClick={()=>setView('grid')}><StudioIcon name="grid"/></button><button type="button" aria-label={t("Список")} aria-pressed={view==='list'} onClick={()=>setView('list')}><StudioIcon name="list"/></button></div></div>
    <section className={'home-board-grid studio-view-'+view} aria-label={t("Ваши доски")}>
      {boards?.filter(b=>b.title.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())).sort((a,b)=>Number(favorites.includes(b.id))-Number(favorites.includes(a.id))).map(b=><article className="home-board" data-stage={b.stage} key={b.id}><div className="home-board-top"><span className="studio-board-mark"><StudioIcon name="grid"/></span><button className="studio-favorite" type="button" aria-label={favorites.includes(b.id)?t("Убрать из избранного"):t("В избранное")} aria-pressed={favorites.includes(b.id)} onClick={()=>setFavorites(old=>old.includes(b.id)?old.filter(x=>x!==b.id):[...old,b.id])}><StudioIcon name="star"/></button>{b.own&&<details className="home-menu"><summary aria-label={t("Действия доски")}>···</summary><div><button onClick={()=>setEditing(editing===b.id?null:b.id)}>{t("Переименовать")}</button><button onClick={()=>{setCopySource(b);setMode("copy");}}>{t("Копировать")}</button><button className="danger" onClick={()=>{if(confirm(t("Удалить доску «{title}»?").replace("{title}",()=>b.title)))void api('/boards/'+b.id,undefined,'DELETE').then(()=>setBoards(old=>old?.filter(x=>x.id!==b.id))).catch(err=>setError(errorText(err)));}}>{t("Удалить")}</button></div></details>}</div><a className="home-board-link" href={'#board='+b.id}><h2>{b.title}</h2><p className="muted">{t(stages[b.stage])} · {b.own?t("Ведущий"):t("Участник")} <span>↗</span></p></a>
      {editing===b.id&&b.own&&<Form label={t("Сохранить")} onSave={async data=>{const updated=await api<Board>('/boards/'+b.id+'/change',{type:'settings',title:data.title});setBoards(old=>old?.map(x=>x.id===b.id?{...x,title:updated.title}:x));setEditing(null);}}><input aria-label={t("Название")} name="title" defaultValue={b.title} required maxLength={100}/></Form>}</article>)}
      {boards && query.trim() && !boards.some(b=>b.title.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())) && <p className="muted">{t("Ничего не найдено")}</p>}
      {boards&&!query.trim()&&<button className="home-new" onClick={()=>setMode('board')}>＋<span>{t("Новая ретроспектива")}</span></button>}
      {!boards&&!error&&<p>{t("Загрузка…")}</p>}
    </section>
    <dialog ref={modal} className="home-dialog" onClose={()=>setMode(null)} onClick={e=>{if(e.target===e.currentTarget)setMode(null);}}><div className="home-dialog-body"><header><h2>{mode==='copy'?t("Копирование доски"):mode==='board'?t("Новая ретроспектива"):t("Мои шаблоны")}</h2><button aria-label={t("Закрыть")} onClick={()=>setMode(null)}>×</button></header>
      {mode==='copy'&&copySource&&<Form label={t("Создать копию")} onSave={async data=>{const {id}=await api<{id:string}>('/boards/'+copySource.id+'/copy',{title:data.title,content:data.content==='full'});setMode(null);location.hash='board='+id;}}><label>{t("Название")}<input name="title" defaultValue={copySource.title} required maxLength={100}/></label><label>{t("Что копировать")}<select name="content"><option value="structure">{t("Только колонки и настройки")}</option><option value="full">{t("Колонки, карточки, комментарии и договорённости")}</option></select></label><p className="muted">{t("Голоса, реакции и приглашения не переносятся.")}</p></Form>}
      {mode==='board'&&<Form label={t("Создать доску")} onSave={async data=>{const selected=custom.find(t=>t.id===data.template);const {id}=await api<{id:string}>('/boards',selected?{...data,template:'custom',columns:selected.columns}:{...data,locale});setMode(null);location.hash='board='+id;}}><label>{t("Название")}<input name="title" required maxLength={100} placeholder={t("Ретро спринта")}/></label><label>{t("Шаблон")}<select name="template" required>{Object.entries(templates).map(([id,template])=><option key={id} value={id}>{t(template.label)}</option>)}{custom.map(t=><option key={t.id} value={t.id}>{t.label}</option>)}</select></label><button type="button" onClick={()=>{editTemplate();setMode('templates');}}>{t("Управление шаблонами")}</button></Form>}
      {mode==='templates'&&<><div className="template-list">{custom.map(template=><div key={template.id}><button onClick={()=>editTemplate(template)}>{template.label} · {template.columns.length}{" "+t("кол.")}</button><button className="danger" aria-label={t("Удалить")+" "+template.label} onClick={()=>{if(confirm(t("Удалить шаблон?"))){saveTemplates(custom.filter(x=>x.id!==template.id));if(templateId===template.id)editTemplate();}}}>×</button></div>)}</div><button onClick={()=>editTemplate()}>{t("+ Новый шаблон")}</button><Form key={templateId??'new'} label={t("Сохранить шаблон")} onSave={async data=>{const columns=draft.map(c=>c.trim());const label=String(data.label).trim();if(!label||columns.some(c=>!c||c.length>60))throw Error(t("Заполните название и все колонки"));const item={id:templateId??crypto.randomUUID(),label,columns};saveTemplates([...custom.filter(t=>t.id!==item.id),item]);editTemplate();setMode('board');}}><label>{t("Название шаблона")}<input name="label" defaultValue={custom.find(t=>t.id===templateId)?.label??''} required maxLength={80}/></label><div className="template-columns">{draft.map((c,i)=><div className="template-column" key={i}><span>{i+1}</span><input aria-label={t("Колонка")+" "+(i+1)} value={c} placeholder={t("Название колонки")} required maxLength={60} onChange={e=>setDraft(old=>old.map((v,j)=>j===i?e.target.value:v))}/><button type="button" disabled={i===0} aria-label={t("Выше")} onClick={()=>setDraft(old=>{const next=[...old];[next[i-1],next[i]]=[next[i],next[i-1]];return next;})}>↑</button><button type="button" disabled={draft.length===1} aria-label={t("Удалить колонку")} onClick={()=>setDraft(old=>old.filter((_,j)=>j!==i))}>×</button></div>)}</div><button type="button" disabled={draft.length>=12} onClick={()=>setDraft(old=>[...old,''])}>{t("+ Добавить колонку")}</button><div className="template-preview">{draft.map((c,i)=><div key={i}>{c||t("Колонка")}</div>)}</div></Form><p className="muted">{t("Шаблоны хранятся в этом браузере.")}</p></>}
    </div></dialog>
  </div>;
}

type Change = (data:object)=>Promise<Board>;
function useTimerSound(deadline:number|null, now:number, shared:boolean, tone:TimerTone) {
  const context = useRef<AudioContext|null>(null);
  const armed = useRef<number|null>(null);
  const played = useRef<number|null>(null);
  const [enabled,setEnabled] = useState(false);

  useEffect(()=>()=>{ if (context.current) void context.current.close(); },[]);
  useEffect(()=>{
    if (!shared || !deadline) { armed.current=null; return; }
    if (now < deadline) { armed.current=deadline; return; }
    const audio=context.current;
    if (!audio || audio.state!=='running' || armed.current!==deadline || played.current===deadline) return;
    played.current=deadline;
    const loud = tone==='loud';
    const frequencies = { soft:[440,550], bell:[1046,784,1046], chime:[660,880,1100], loud:[880,1175,880,1175] };
    for (const [index,frequency] of (frequencies[tone] ?? frequencies.chime).entries()) {
      const oscillator=audio.createOscillator();
      const level=audio.createGain();
      const start=audio.currentTime+index*0.19;
      oscillator.frequency.value=frequency;
      oscillator.type=loud?'triangle':'sine';
      level.gain.setValueAtTime(0.001,start);
      level.gain.exponentialRampToValueAtTime(loud?0.34:0.12,start+0.02);
      level.gain.exponentialRampToValueAtTime(0.001,start+0.16);
      oscillator.connect(level).connect(audio.destination);
      oscillator.start(start);
      oscillator.stop(start+0.17);
    }
  },[deadline,now,enabled,shared,tone]);

  const unlock = async () => {
    context.current ??= new AudioContext();
    await context.current.resume();
    setEnabled(context.current.state==='running');
  };
  useEffect(()=>{
    const gesture = () => { if (!context.current || context.current.state!=='running') void unlock().catch(()=>{}); };
    window.addEventListener('pointerup',gesture);
    window.addEventListener('keydown',gesture);
    return ()=>{ window.removeEventListener('pointerup',gesture); window.removeEventListener('keydown',gesture); };
  },[]);
  return { enabled, unlock };
}

function AccentSelect({value='violet'}:{value?:keyof typeof accents}) {
  const { t } = useLocale();
  return <label>{t("Цвет")}<select name="accent" defaultValue={value}>
    {Object.entries(accents).map(([color,label])=><option key={color} value={color}>{t(label)}</option>)}
  </select></label>;
}

function BoardTool({ label, hint, icon, pressed, onClick, className, children }:{
  label:string; hint:string; icon:'focus'|'density'|'settings'; pressed?:boolean;
  onClick:()=>void; className?:string; children?:ReactNode;
}) {
  const hintId = useId();
  const [dismissed,setDismissed] = useState(false);

  return <span className="studio-tool" data-dismissed={dismissed}
    onPointerEnter={()=>setDismissed(false)} onBlur={()=>setDismissed(false)}
    onKeyDown={event=>{if(event.key==='Escape')setDismissed(true);}}>
    <button type="button" className={className} aria-label={label} aria-describedby={hintId}
      aria-pressed={pressed} onClick={onClick}>
      <StudioIcon name={icon}/>{children}
    </button>
    <span className="studio-tool-hint" id={hintId} role="tooltip">{hint}</span>
  </span>;
}

function BoardPage({id,onUnauthorized}:{id:string; onUnauthorized:()=>void}) {
  const { locale, t } = useLocale();
  const [board,setBoard] = useState<Board>();
  const [focus,setFocus]=useState(false);
  const [density,setDensity]=useState(()=>localStorage.getItem('retrospace.density')==='comfortable'?'comfortable':'compact');
  useEffect(()=>{document.documentElement.dataset.studioFocus=String(focus);return()=>{delete document.documentElement.dataset.studioFocus;};},[focus]);
  useEffect(()=>{document.documentElement.dataset.studioDensity=density;localStorage.setItem('retrospace.density',density);return()=>{delete document.documentElement.dataset.studioDensity;};},[density]);
  useLayoutEffect(()=>{
    const root=document.documentElement;
    if(board?.boardTheme){root.dataset.boardTheme=board.boardTheme;root.dataset.theme=board.boardTheme;}
    return ()=>{delete root.dataset.boardTheme;root.dataset.theme=localStorage.getItem('theme')||'light';};
  },[board?.boardTheme]);
  const [err,setErr] = useState('');
  const [live,setLive] = useState(false);
  const [invite,setInvite] = useState('');
  const [settings,setSettings] = useState(false);
  const drawer = useRef<HTMLDialogElement>(null);
  useEffect(()=>{ const dialog=drawer.current; if(settings && dialog && !dialog.open) dialog.showModal(); else if(!settings && dialog?.open) dialog.close(); },[settings,board?.own]);
  const [drag,setDrag]=useState<{kind:'column'|'card';column:number;id?:string;version:number}|null>(null);
  const [dropTarget,setDropTarget]=useState<number|null>(null);
  const [mergeTarget,setMergeTarget]=useState<string|null>(null);
  const endDrag = () => {
    setDrag(null);
    setDropTarget(null);
    setMergeTarget(null);
  };
  const [compose,setCompose]=useState<number|null>(null);
  const [sort,setSort] = useState('votes');
  const [rename,setRename] = useState(false);
  const titleButton = useRef<HTMLButtonElement>(null);
  const closeRename = () => {
    setRename(false);
    requestAnimationFrame(()=>titleButton.current?.focus());
  };
  useEffect(()=>{const handler=(e:KeyboardEvent)=>{if(document.querySelector('dialog[open]')||e.target instanceof Element&&e.target.closest('input,textarea,select,button,[contenteditable]'))return;if(e.key==='Escape')setFocus(false);if(e.altKey&&e.key.toLowerCase()==='n'&&board&&board.stage!=='done'&&(board.enabledStages.length===0||board.stage==='collect')){e.preventDefault();setCompose(0);}};window.addEventListener('keydown',handler);return()=>window.removeEventListener('keydown',handler);},[board]);
  const positions = useRef(new Map<string,{top:number;column:Element;index:number}>());
  const motions = useRef(new Map<string,Animation>());
  const columnsRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    const next = new Map<string,{top:number;column:Element;index:number}>();
    const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    columnsRef.current?.querySelectorAll<HTMLElement>('.column').forEach(column=>{
      column.querySelectorAll<HTMLElement>('[data-card-id]').forEach((el,index)=>{
        const id=el.dataset.cardId!;
        const top=el.offsetTop;
        const old=positions.current.get(id);
        next.set(id,{top,column,index});
        if(reduced) return;
        if(old && old.column===column && old.index!==index){
          const running=motions.current.get(id);
          const visual=running ? new DOMMatrixReadOnly(getComputedStyle(el).transform==='none'?'matrix(1,0,0,1,0,0)':getComputedStyle(el).transform).m42 : 0;
          running?.cancel();
          const delta=old.top-top+visual;
          if(Math.abs(delta)>1){
            const animation=el.animate([{transform:'translateY('+delta+'px)'},{transform:'translateY(0)'}],{duration:220,easing:'ease-out'});
            motions.current.set(id,animation);
            animation.onfinish=()=>{if(motions.current.get(id)===animation) motions.current.delete(id);};
          } else motions.current.delete(id);
        } else if(!old && positions.current.size){
          el.animate([{opacity:0,transform:'translateY(-8px)'},{opacity:1,transform:'translateY(0)'}],{duration:200});
        }
      });
    });
    for(const [id,animation] of motions.current) if(!next.has(id)){animation.cancel();motions.current.delete(id);}
    positions.current=next;
  },[board,sort]);
  const [tab,setTab] = useState<'board'|'actions'|'history'>('board');
  const [tick,setTick] = useState(Date.now);
  const [clock,setClock] = useState(0);
  const sound = useTimerSound(board?.deadline ?? null,tick+clock,board?.timerSound ?? false,board?.timerTone ?? 'chime');
  const path = '/boards/'+encodeURIComponent(id);
  const accept = (data:Board) => {
    const received=Date.now();
    setClock(data.now-received);
    setTick(received);
    setBoard(previous=>previous && previous.revision>data.revision ? previous : data);
  };

  useEffect(()=>{
    let active = true;
    let socket:WebSocket|undefined;
    let retry:number|undefined;
    let fetching=false;
    let queued=false;
    async function refresh() {
      if (fetching) { queued=true; return; }
      fetching=true;
      try {
        const data = await api<Board>(path);
        if (active) accept(data);
      } catch (error) {
        if (active) {
          if (error instanceof ApiError && error.status===401) onUnauthorized();
          if (error instanceof ApiError && error.status===404) setBoard(undefined);
          setErr(errorText(error));
        }
      } finally {
        fetching=false;
        if (active && queued) { queued=false; void refresh(); }
      }
    }
    function connect() {
      socket=new WebSocket((location.protocol==='https:'?'wss:':'ws:')+'//'+location.host+'/api/live/'+encodeURIComponent(id));
      socket.onopen=()=>{ if (active) setLive(true); };
      socket.onmessage=()=>void refresh();
      socket.onclose=()=>{
        if (active) { setLive(false); retry=window.setTimeout(connect,4000); }
      };
    }
    void refresh();
    connect();
    const poll=window.setInterval(()=>{ if(socket?.readyState!==WebSocket.OPEN) void refresh(); },8000);
    const ticker=window.setInterval(()=>setTick(Date.now()),250);
    return ()=>{
      active=false;
      window.clearTimeout(retry);
      window.clearInterval(poll);
      window.clearInterval(ticker);
      socket?.close();
    };
  },[id,path]);

  const change:Change = async (data)=>{
    const state=await api<Board>(path+'/change',{columnVersion:board?.columnVersion,...data});
    accept(state);
    return state;
  };
  const act = (work:()=>Promise<unknown>) => {
    setErr('');
    void work().catch(error=>setErr(errorText(error)));
  };
  if (!board) return <><a href="#" className="back-link"><svg className="ui-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M19 12H5m7-7-7 7 7 7"/></svg>{" "+t("Все доски")}</a><p role={err?'alert':undefined}>{err?t(err):t("Загрузка…")}</p></>;
  const canGroup = canGroupCards(board);
  const canMoveCards = board.enabledStages.length===0 || ['collect','discuss'].includes(board.stage);
  const online = board.online?.filter(participant=>focus || !participant.self) ?? [];
  const remaining = Math.max(0, Math.ceil((board.pausedMs ?? ((board.deadline??0) - tick - clock))/1000));
  const running=!!board.deadline && remaining>0;
  const paused=!!board.pausedMs;
  const formatted = String(Math.floor(remaining/60)).padStart(2,'0')+':'+String(remaining%60).padStart(2,'0');

  return <>
    <div className="board-heading"><div className="board-heading-title"><a href="#" className="muted back-link"><svg className="ui-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M19 12H5m7-7-7 7 7 7"/></svg>{" "+t("Все доски")}</a>
        {rename && board.own ? <div className="board-title-form">
          <Form label={t("Сохранить")} compact icon={<StudioIcon name="check"/>} onSave={async data=>{
            await change({type:'settings',title:data.title});
            closeRename();
          }}>
            <input autoFocus aria-label={t("Название доски")} name="title" defaultValue={board.title}
              required maxLength={100} onKeyDown={event=>{if(event.key==='Escape'){event.preventDefault();closeRename();}}}/>
            <button type="button" aria-label={t("Отмена")} title={t("Отмена")} onClick={closeRename}><StudioIcon name="close"/></button>
          </Form>
        </div> : <h1>{board.own ? <button ref={titleButton} type="button" className="title-edit"
          onClick={()=>setRename(true)} title={t("Переименовать доску")}>{board.title} <StudioIcon name="edit"/></button> : board.title}</h1>}
      </div>
      <div className="tools studio-board-tools">
        <BoardTool icon="focus" label={t("Режим фокусировки")} pressed={focus}
          hint={focus?t("Показать верхнюю панель и ссылку на все доски"):t("Скрыть верхнюю панель и ссылку на все доски")}
          onClick={()=>setFocus(value=>!value)}/>
        <BoardTool icon="density" label={t("Комфортная плотность карточек")} pressed={density==='comfortable'}
          hint={density==='comfortable'?t("Сделать карточки компактнее"):t("Увеличить отступы и текст карточек")}
          onClick={()=>setDensity(value=>value==='compact'?'comfortable':'compact')}/>
        {online.length>0 && <div className="studio-presence" role="group" aria-label={t("Участники онлайн")}>
          {online.slice(0,5).map(participant=>{
            const name = board.anonymous || participant.guest ? t(participant.name) : participant.name;
            return <span className="studio-avatar" key={participant.id} title={name}>{name.slice(0,1).toLocaleUpperCase(locale)}</span>;
          })}
          {online.length>5 && <small>+{online.length-5}</small>}
        </div>}
        <span className="status" data-live={live}>{live?t("В сети"):t("Переподключение")}</span>
        {board.own && <BoardTool className="studio-settings" icon="settings" label={t("Настройки доски")}
          hint={t("Открыть настройки и приглашения")} onClick={()=>setSettings(true)}>{t("Настройки доски")}</BoardTool>}
      </div>
    </div>
    {board.own && <dialog ref={drawer} className="settings-drawer" aria-labelledby="settings-title" onClose={()=>setSettings(false)} onClick={e=>{if(e.target===e.currentTarget)setSettings(false);}}><div className="drawer-body"><header className="drawer-header"><h2 id="settings-title">{t("Настройки доски")}</h2><button autoFocus onClick={()=>setSettings(false)} aria-label={t("Закрыть настройки")}>×</button></header>
    {err && <p className="error" role="alert">{t(err)}</p>}
    <button onClick={()=>act(async()=>setInvite((await api<{url:string}>(path+'/invite',{})).url))}>{t("Создать приглашение")}</button>
    {invite && <div className="panel invite"><label>{t("Одноразовая ссылка на 24 часа")}<input value={invite} readOnly onFocus={e=>e.target.select()}/></label>
      <button onClick={()=>act(async()=>{ await navigator.clipboard.writeText(invite); setInvite(''); })}>{t("Скопировать")}</button></div>}
    <section className="panel controls"><h2>{t("Общие настройки")}</h2>
      <section className="share">
        <button type="button" aria-pressed={Boolean(board.publicKey)} onClick={()=>act(()=>change({type:'public',enabled:!board.publicKey}))}>
          {board.publicKey?t("Закрыть гостевой доступ"):t("Открыть доступ по ссылке")}
        </button>
        {board.publicKey && <label>{t("Гостевая ссылка для входа без регистрации") +" "}<input readOnly value={location.origin+'/#guest='+board.id+'.'+board.publicKey} onFocus={e=>e.target.select()}/>
        </label>}
      </section>
      <div className="controls-grid">
        {board.stage==='collect' && <Form label={t("Сохранить видимость")} onSave={data=>change({type:'privacy',hidden:Boolean(data.hidden),anonymous:Boolean(data.anonymous)})}>
          <label className="check"><input name="hidden" type="checkbox" defaultChecked={board.hidden}/>{t("Скрыть карточки других участников")}</label>
          <label className="check"><input name="anonymous" type="checkbox" defaultChecked={board.anonymous}/>{t("Анонимные карточки и комментарии")}</label>
        </Form>}
        <Form label={t("Переименовать")} onSave={data=>change({type:'settings',title:data.title})}>
          <label>{t("Название")}<input name="title" defaultValue={board.title} required maxLength={100}/></label>
        </Form>
        {board.stage!=='done' && <Form label={t("Изменить лимит")} onSave={data=>change({type:'budget',budget:Number(data.budget)})}>
          <label>{t("Голосов на участника")}<input name="budget" type="number" min="1" max="20" defaultValue={board.budget} required/></label>
        </Form>}
        <button className="danger" onClick={()=>{
          if (confirm(t("Удалить доску и все её карточки и договорённости?"))) act(async()=>{
            await api(path,undefined,'DELETE'); location.hash='';
          });
        }}>{t("Удалить доску")}</button>
      </div>
    </section>
    <section className="panel controls"><h2>{t("Оформление доски")}</h2><p className="muted">{t("Общая тема применяется у всех участников.")}</p><button type="button" aria-pressed={!board.boardTheme} onClick={()=>act(()=>change({type:'boardTheme',theme:null}))}>{t("Личные темы участников")}</button><div className="theme-grid board-theme-grid">{themes.map(([id,name,desc])=><button type="button" key={id} className="theme-choice" aria-pressed={board.boardTheme===id} onClick={()=>act(()=>change({type:'boardTheme',theme:id}))}><div className="theme-preview" data-palette={id}><div className="theme-preview-top"><span className="preview-brand"><img src="/retrospace.svg" alt=""/> RetroSpace</span><i/></div><div className="theme-preview-columns">{[0,1,2].map(n=><div key={n}><i/><b/><b/></div>)}</div></div><div className="theme-choice-label"><strong>{t(name)}</strong>{board.boardTheme===id&&<span>✓</span>}</div><small>{t(desc)}</small></button>)}</div></section>
    {board.isOwner && <section className="panel controls"><h2>{t("Ведущие доски")}</h2><p className="muted">{t("Пригласите коллегу обычной ссылкой. После регистрации или входа и присоединения назначьте его ведущим здесь. Права можно отозвать.")}</p><div className="facilitator-list">{board.members.map(m=><div className="facilitator-row" key={m.id}><span className="facilitator-avatar" aria-hidden="true">{m.name.trim().slice(0,1).toUpperCase()}</span><div className="facilitator-info"><strong>{m.name}</strong><small>{m.facilitator?t("Ведущий"):t("Участник")}</small></div><button type="button" className="facilitator-switch" role="switch" aria-label={t("Права ведущего:")+" "+m.name} aria-checked={m.facilitator} onClick={()=>act(()=>change({type:'facilitator',id:m.id,enabled:!m.facilitator}))}><span/></button></div>)}</div></section>}
    <section className="panel controls"><h2>{t("Реакции карточек")}</h2><p className="muted">{t("Основная реакция отображается у всех участников. Остальные доступны через три точки.")}</p><div className="emoji-grid">{reactionOptions.map(emoji=><button key={emoji} type="button" aria-label={t("Основная реакция")+" "+emoji} aria-pressed={(board.defaultEmoji??'👍')===emoji} onClick={()=>act(()=>change({type:'defaultEmoji',emoji}))}>{emoji}</button>)}</div></section>
    <section className="panel controls"><h2>{t("Сигнал таймера")}</h2><label>{t("Мелодия")}<select value={board.timerTone} disabled={board.stage==='done'} onChange={e=>act(()=>change({type:'timerTone',tone:e.target.value}))}><option value="chime">{t("Три ноты")}</option><option value="soft">{t("Мягкий сигнал")}</option><option value="bell">{t("Колокольчик")}</option><option value="loud">{t("Громкий сигнал")}</option></select></label></section>
    <section className="panel controls"><h2>{t("Этапы встречи")}</h2>
      <Form key={board.enabledStages.join(',')} label={t("Сохранить этапы")} onSave={data=>change({type:'stageConfig',enabledStages:Object.keys(stages).filter(key=>Boolean(data[key]))})}>
        <p className="muted">{t("Снимите все отметки для свободного режима без этапов.")}</p>
        {Object.entries(stages).map(([key,title])=><label className="check" key={key}><input type="checkbox" name={key} defaultChecked={board.enabledStages.includes(key as Stage)}/>{t(title)}</label>)}
      </Form>
    </section>
    </div></dialog>}
    <section className="panel meeting studio-meeting">
      {board.enabledStages.length>0 && <div><h2>{t("Этап встречи")}</h2><div className="stages studio-stages">
        {Object.entries(stages).filter(([key])=>board.enabledStages.includes(key as Stage)).map(([key,title])=><button type="button" className={board.stage===key?'selected':''} key={key}
          aria-pressed={board.stage===key} disabled={!board.own || board.stage===key}
          onClick={()=>act(()=>change({type:'stage',stage:key}))}>{t(title)}</button>)}
      </div></div>}
      <div className="timer" data-running={running} data-paused={paused}><span>{t("Таймер")}</span><strong>{formatted}</strong>
        {board.own && <button type="button" aria-pressed={board.timerSound} disabled={board.stage==='done'} onClick={()=>act(async()=>{if(!board.timerSound) void sound.unlock().catch(()=>{}); await change({type:'timerSound',enabled:!board.timerSound});})}>{board.timerSound?t("🔔 Звук всем"):t("🔕 Звук всем")}</button>}
        {!board.own && board.timerSound && <span className="muted">{t("🔔 Звук включён ведущим")}</span>}
        {board.timerSound && !sound.enabled && <button type="button" title={t("Разрешить браузеру воспроизвести сигнал окончания таймера в этой вкладке")} onClick={()=>act(sound.unlock)}>{t("Включить звук у себя")}</button>}
        {board.own && board.stage!=='done' && !running && !paused && <Form label={t("Пуск")} onSave={data=>change({type:'timer',seconds:Number(data.minutes)*60})}>
          <input name="minutes" type="number" aria-label={t("Минуты")} min="1" max="120" defaultValue="5" required/>
        </Form>}
        {board.own && board.stage!=='done' && (running||paused) && <><button type="button" onClick={()=>act(()=>change({type:paused?'timerResume':'timerPause'}))}>{paused?t("Продолжить"):t("Пауза")}</button><button type="button" onClick={()=>act(()=>change({type:'timer',seconds:0}))}>{t("Стоп")}</button></>}</div>
    </section>
    {err && <p className="error" role="alert">{t(err)} <button onClick={()=>setErr('')}>{t("Закрыть")}</button></p>}
    <nav className="tabs" aria-label={t("Разделы доски")}>
      {(['board','actions','history'] as const).map(key=><button key={key} aria-pressed={tab===key} className={tab===key?'selected':''}
        onClick={()=>setTab(key)}>{{board:t("Карточки"),actions:t("Договорённости"),history:t("История")}[key]}</button>)}
    </nav>
    {tab==='board' && <>
      {(board.hidden || board.anonymous || board.stage==='vote') && <p className="muted">
        {[board.hidden&&t("Видны только ваши карточки"),board.anonymous&&t("Имена авторов скрыты"),board.stage==='vote'&&t("Осталось голосов:")+" "+(board.budget-board.votesUsed)].filter(Boolean).join(' · ')}
      </p>}
      <div className="board-sort"><label>{t("Сортировка") +" "}<select value={sort} onChange={e=>setSort(e.target.value)}><option value="votes">{t("По голосам")}</option><option value="new">{t("Сначала новые")}</option><option value="old">{t("Сначала старые")}</option><option value="reactions">{t("По реакциям")}</option><option value="comments">{t("По комментариям")}</option></select></label>
      {board.own && board.stage!=='done' && board.columns.length<12 && <details className="compact-add"><summary>{t("+ Колонка")}</summary><Form label={t("Добавить")} reset onSave={data=>change({...data,type:'columnAdd'})}><label>{t("Название")}<input name="name" required maxLength={60}/></label><AccentSelect/></Form></details>}</div>
      <div className="columns" ref={columnsRef}>
        {board.columns.map((title,column)=>{
          const cards=board.cards.filter(c=>c.column===column).sort((a,b)=>sort==='new'?board.cards.indexOf(b)-board.cards.indexOf(a):sort==='old'?board.cards.indexOf(a)-board.cards.indexOf(b):sort==='reactions'?b.reactions.reduce((n,r)=>n+r.count,0)-a.reactions.reduce((n,r)=>n+r.count,0):sort==='comments'?b.comments.length-a.comments.length:(b.votes??0)-(a.votes??0));
          return <section className="column" data-accent={board.accents[column]} key={column+'-'+title} data-drop={drag&&dropTarget===column&&drag.column!==column?'true':undefined}
            onDragOver={e=>{
              setMergeTarget(null);
              if(drag && drag.column!==column && (drag.kind==='column' || canMoveCards)){
                e.preventDefault();
                e.dataTransfer.dropEffect='move';
                setDropTarget(column);
              }
            }}
            onDrop={e=>{
              if(!drag)return;
              e.preventDefault();
              endDrag();
              if(drag.column===column || (drag.kind==='card' && !canMoveCards))return;
              act(()=>change(drag.kind==='column'
                ? {type:'columnMove',column:drag.column,destination:column,columnVersion:drag.version}
                : {type:'cardMove',id:drag.id,column,columnVersion:drag.version}));
            }}>
            <div className="column-header">
            {board.own&&board.stage!=='done'&&<span className="column-grip" draggable title={t("Перетащить колонку")} aria-label={t("Перетащить колонку")} onDragStart={e=>{e.dataTransfer.setData('text/plain','retrospace-column');e.dataTransfer.effectAllowed='move';setDrag({kind:'column',column,version:board.columnVersion});}} onDragEnd={endDrag}>⠿</span>}
            {board.own && board.stage!=='done' ? <>
              <button type="button" className="column-edit-trigger" aria-haspopup="dialog"
                aria-label={t("Редактировать колонку:")+" "+title}
                onClick={event=>{
                  setErr('');
                  const dialog = event.currentTarget.nextElementSibling;
                  if(dialog instanceof HTMLDialogElement)dialog.showModal();
                }}>
                <span className="column-title" title={title}>{title}</span>
                <span className="column-meta">{cards.length}<StudioIcon name="edit"/></span>
              </button>
              <dialog className="column-settings" aria-label={t("Настройки колонки")}
                onClick={event=>{if(event.target===event.currentTarget)event.currentTarget.close();}}>
                <div className="column-dialog-body">
                  <header><h2>{t("Настройки колонки")}</h2><button type="button" aria-label={t("Закрыть")}
                    onClick={event=>event.currentTarget.closest('dialog')?.close()}><StudioIcon name="close"/></button></header>
                  {err && <p className="error" role="alert">{t(err)}</p>}
          <div className="column-order"><span className="muted">{t("Позиция") +" "}{column+1}</span><button disabled={column===0} title={t("Переместить влево")} aria-label={t("Переместить влево:")+" "+title} onClick={()=>act(()=>change({type:'columnMove',column,destination:column-1}))}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M19 12H5m7-7-7 7 7 7"/></svg></button><button disabled={column===board.columns.length-1} title={t("Переместить вправо")} aria-label={t("Переместить вправо:")+" "+title} onClick={()=>act(()=>change({type:'columnMove',column,destination:column+1}))}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14m-7-7 7 7-7 7"/></svg></button></div>
          <Form label={t("Сохранить колонку")} onSave={data=>change({...data,type:'columnEdit',column})}>
            <label>{t("Название")}<input name="name" defaultValue={title} required maxLength={60}/></label>
            <AccentSelect value={board.accents[column]}/>
          </Form>
          {board.columns.length>1 && <Form label={t("Удалить колонку")} onSave={async data=>{
            if (confirm(t("Удалить колонку? Её карточки будут перенесены в выбранную колонку."))) {
              await change({type:'columnRemove',column,destination:Number(data.destination)});
            }
          }}>
            <label>{t("Куда перенести карточки")}<select name="destination" required>
              {board.columns.map((name,i)=>i===column?null:<option key={i} value={i}>{name}</option>)}
            </select></label>
          </Form>}
                </div>
              </dialog>
            </> : <h2><span className="column-title" title={title}>{title}</span><span className="column-meta">{cards.length}</span></h2>}
            </div>
            {(board.enabledStages.length===0 || board.stage==='collect') && <div className="card-compose">{compose!==column&&<button className="compose-toggle" type="button" aria-label={t("Добавить карточку:")+" "+title} aria-expanded={false} onClick={()=>setCompose(column)}>+</button>}{compose===column&&<Form compact label={t("Добавить карточку")} onSave={async data=>{await change({type:'cardAdd',column,text:data.text});setCompose(null);}}>
              <textarea autoFocus name="text" aria-label={t("Карточка:")+" "+title} placeholder={t("Запишите мысль…")} required maxLength={2000}/>
              <button type="button" className="compose-cancel" title={t("Отмена")} aria-label={t("Отмена")} onClick={()=>setCompose(null)}>×</button>
            </Form>}</div>}
            {cards.map(card=>{
              const source = canGroup && drag?.kind==='card' && drag.id!==card.id ? drag.id : null;
              return <div key={card.id} className="card-drag-wrap" data-merge-target={mergeTarget===card.id||undefined} data-merge-hint={t("Отпустите для объединения")}
                onDragEnd={endDrag}
                onDragOver={event=>{
                  if(!source)return;
                  event.preventDefault();
                  event.stopPropagation();
                  event.dataTransfer.dropEffect='move';
                  setDropTarget(null);
                  setMergeTarget(card.id);
                }}
                onDragLeave={event=>{
                  if(event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget))return;
                  setMergeTarget(current=>current===card.id?null:current);
                }}
                onDrop={event=>{
                  if(!source)return;
                  event.preventDefault();
                  event.stopPropagation();
                  endDrag();
                  act(()=>change({type:'cardMerge',id:card.id,source}));
                }}>
                <CardView {...{card,board,change,act}} onDragCard={event=>{
                  event.dataTransfer.setData('text/plain','retrospace-card');
                  event.dataTransfer.effectAllowed='move';
                  setDrag({kind:'card',id:card.id,column,version:board.columnVersion});
                }}/>
              </div>;
            })}
            {!cards.length && board.stage!=='collect' && <p className="muted">{t("Карточек пока нет.")}</p>}
          </section>;
        })}

      </div>
    </>}
    {tab==='actions' && <section className="panel records">
      <h2>{t("Договорённости")}</h2>
      {!board.actions.length && <p className="muted">{t("Договорённостей пока нет.")}</p>}
      {board.actions.map(a=><article key={a.id}><p><strong>{a.text}</strong></p><p>{a.responsible} · {a.done?t("Выполнено"):t("В работе")}</p>
        {board.own && <>
          <button onClick={()=>act(()=>change({type:'actionToggle',id:a.id}))}>{a.done?t("Вернуть в работу"):t("Отметить выполненной")}</button>
          <details><summary>{t("Редактировать")}</summary>
            <Form label={t("Сохранить")} onSave={data=>change({...data,type:'actionEdit',id:a.id})}>
              <label>{t("Действие")}<input name="text" defaultValue={a.text} required maxLength={500}/></label>
              <label>{t("Ответственный")}<input name="responsible" defaultValue={a.responsible} required maxLength={80}/></label>
            </Form>
            <button className="danger" onClick={()=>{ if(confirm(t("Удалить договорённость?"))) act(()=>change({type:'actionRemove',id:a.id})); }}>{t("Удалить")}</button>
          </details>
        </>}
      </article>)}
      {board.own && (board.enabledStages.length===0 || board.stage==='actions') && <Form label={t("Добавить договорённость")} reset onSave={data=>change({...data,type:'actionAdd'})}>
        <label>{t("Действие")}<input name="text" required maxLength={500}/></label>
        <label>{t("Ответственный")}<input name="responsible" required maxLength={80}/></label>
      </Form>}
    </section>}
    {tab==='history' && <section className="panel records"><h2>{t("История встречи")}</h2>
      {!board.history.length && <p className="muted">{t("Событий пока нет.")}</p>}
      {board.history.map(h=><article key={h.id}><time dateTime={new Date(h.at).toISOString()}>{new Date(h.at).toLocaleString(locale)}</time> {t(h.label)}</article>)}
    </section>}
  </>;
}

const canGroupCards = (board:Board) => board.own && !board.hidden && board.stage!=='done';

function CardView({card,board,change,act,onDragCard}:{card:Card;board:Board;change:Change;act:(work:()=>Promise<unknown>)=>void;onDragCard:(e:import("react").DragEvent<HTMLElement>)=>void}) {
  const { t } = useLocale();
  const update = (type:string, extra:object={})=>change({type,id:card.id,...extra});
  const [editing,setEditing] = useState(false);
  const [commentsOpen,setCommentsOpen] = useState(false);
  const [merging,setMerging] = useState(false);
  const canGroup = canGroupCards(board);
  const canMerge = canGroup && board.cards.length>1;
  const reactionDialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{if(board.hidden || board.stage==='done') reactionDialog.current?.close();},[board.hidden,board.stage]);
  const canEdit = (board.own||card.mine) && (board.enabledStages.length===0 || ['collect','discuss'].includes(board.stage));
  const draggableCard=(canEdit||canMerge)&&!editing&&board.stage!=='done';
  const dragBlocked=useRef(false);
  return <article className="card" data-card-id={card.id} draggable={draggableCard}
    onPointerDown={e=>{dragBlocked.current=e.target instanceof Element&&!!e.target.closest('button,input,textarea,select,a,dialog,summary,label,[contenteditable]');}}
    onDragStart={e=>{if(!draggableCard||dragBlocked.current){e.preventDefault();return;}onDragCard(e);}}> 
    {!editing && <div className="card-heading"><p className="card-body">{card.text}</p>
      {canMerge && <button className="card-group-button" type="button" aria-label={t("Объединить карточки")}
        title={t("Объединить карточки")} aria-expanded={merging} onClick={()=>setMerging(value=>!value)}>
        <svg className="ui-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 5h3a5 5 0 0 1 4 2l3 4a3 3 0 0 0 2.4 1H20M4 19h3a5 5 0 0 0 4-2l3-4m3-4 3 3-3 3"/>
        </svg>
      </button>}
      {canGroup && !!card.merged?.length && <button className="card-group-button" type="button"
        aria-label={t("Разъединить")} title={t("Разъединить карточки")} onClick={()=>act(()=>update('cardSplit'))}>
        <svg className="ui-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 12h3a5 5 0 0 0 4-2l3-3a4 4 0 0 1 3-2h3M7 12a5 5 0 0 1 4 2l3 3a4 4 0 0 0 3 2h3M17 2l3 3-3 3m0 8 3 3-3 3"/>
        </svg>
      </button>}
      {canEdit && <button className="pencil" type="button" aria-label={t("Редактировать карточку")} title={t("Редактировать карточку")}
        aria-expanded={editing} onClick={()=>setEditing(!editing)}><svg className="ui-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 20H4v-8L15 1l8 8-11 11ZM12 4l8 8"/></svg></button>}
    </div>}
    <p className="muted byline">{card.author||t("Анонимно")}{card.mine?" "+t("· Ваша карточка"):''}</p>
    {card.merged?.map(part=><div className="card-merged-part" key={part.id}>
      <p className="card-body">{part.text}</p>
      <p className="muted byline">{part.author||t("Анонимно")}</p>
    </div>)}
    {!editing && merging && canMerge && <div className="card-group-tools">
      <Form label={t("Подтвердить")} onSave={async data=>{
        await update('cardMerge',{source:data.source});
        setMerging(false);
      }}>
        <label>{t("Карточка для объединения")}<select name="source" required defaultValue="">
          <option value="" disabled>{t("Выберите карточку")}</option>
          {board.cards.filter(other=>other.id!==card.id).map(other=><option key={other.id} value={other.id}>
            {board.columns[other.column]} · {other.text.slice(0,100)}
          </option>)}
        </select></label>
      </Form>
    </div>}
    {!board.hidden && <div className="reactions">
      {card.reactions.filter(r=>r.emoji===(board.defaultEmoji??'👍')).map(r=><button key={r.emoji} aria-pressed={r.mine} disabled={board.stage==='done'}
        onClick={()=>act(()=>update('reaction',{emoji:r.emoji}))}>{r.emoji} {r.count}</button>)}
      {<><button type="button" aria-label={t("Другие реакции")} aria-haspopup="dialog" title={t("Другие реакции")} onClick={e=>{
        const dialog=reactionDialog.current;
        if(!dialog || dialog.open)return;
        const anchor=e.currentTarget.getBoundingClientRect();
        dialog.showModal();
        if(window.innerWidth>=768){
          dialog.classList.add('emoji-anchored');
          const rect=dialog.getBoundingClientRect();
          dialog.style.setProperty('--emoji-x',Math.max(8,Math.min(anchor.left,window.innerWidth-rect.width-8))+'px');
          dialog.style.setProperty('--emoji-y',Math.max(8,Math.min(anchor.bottom+6+rect.height<=window.innerHeight-8?anchor.bottom+6:anchor.top-rect.height-6,window.innerHeight-rect.height-8))+'px');
          dialog.classList.add('emoji-anchored');
        }
      }}>···</button><dialog ref={reactionDialog} className="emoji-popup" onClose={e=>e.currentTarget.classList.remove("emoji-anchored")} aria-label={t("Выберите реакцию")} onClick={e=>{if(e.target===e.currentTarget)reactionDialog.current?.close();}}><div className="emoji-popup-body"><header><strong>{t("Реакции")}</strong><button type="button" aria-label={t("Закрыть")} onClick={()=>reactionDialog.current?.close()}>×</button></header><div className="emoji-grid">{card.reactions.map(r=><button key={r.emoji} type="button" aria-label={r.emoji} aria-pressed={r.mine} disabled={board.stage==='done'} onClick={()=>{reactionDialog.current?.close();act(()=>update('reaction',{emoji:r.emoji}));}}>{r.emoji}{r.count>0?` ${r.count}`:''}</button>)}</div></div></dialog></>}
      {(board.enabledStages.length===0 || board.stage==='vote' || card.votes!==null) && <button className="card-icon" type="button" aria-label={card.voted?(card.ownVotes && card.ownVotes>1?t("Снять свои голоса"):t("Снять голос")):t("Голосовать")} title={card.voted?(card.ownVotes && card.ownVotes>1?t("Снять свои голоса"):t("Снять голос")):t("Голосовать")} aria-pressed={card.voted} disabled={!(board.enabledStages.length===0 || board.stage==='vote') || (!card.voted&&board.votesUsed>=board.budget)}
        onClick={()=>act(()=>update('vote'))}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="m9 12 3 3 7-8M5 4h14v16H5z"/></svg>{card.votes ?? card.ownVotes ?? (card.voted?1:0)}</button>}
      <button className="card-icon" type="button" aria-label={t("Комментарии:")+" "+card.comments.length} title={t("Комментарии")} aria-expanded={commentsOpen} onClick={()=>setCommentsOpen(v=>!v)}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5H4l2-4a8.5 8.5 0 1 1 15-4.5Z"/></svg>{card.comments.length}</button>
    </div>}
    {!board.hidden && commentsOpen && <div className="card-comments">
      {card.comments.map(c=><div className="comment" key={c.id}><strong>{c.author||t("Анонимно")}</strong><p>{c.text}</p></div>)}
      {board.stage!=='done' && <Form label={t("Отправить")} reset onSave={data=>update('comment',data)}>
        <textarea name="text" aria-label={t("Комментарий")} required maxLength={1000}/>
      </Form>}
    </div>}
    {canEdit && editing && <div className="card-edit">
      <Form label={t("Сохранить")} compact onSave={async data=>{
        await update('cardEdit',{text:data.text,column:Number(data.column)});
        setEditing(false);
      }}>
        <textarea name="text" aria-label={t("Текст карточки")} defaultValue={card.text} required maxLength={2000}/>
        <select name="column" aria-label={t("Колонка")} defaultValue={card.column}>{board.columns.map((title,i)=><option key={i} value={i}>{title}</option>)}</select>
        <div className="edit-tools"><button type="button" title={t("Отмена")} aria-label={t("Отмена")} onClick={()=>setEditing(false)}>×</button><button type="button" className="danger" title={t("Удалить карточку")} aria-label={t("Удалить карточку")} onClick={()=>{if(confirm(card.merged?.length?t("Удалить все карточки в группе?"):t("Удалить карточку?")))act(()=>update("cardRemove"));}}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 10v7m4-7v7"/></svg></button></div>
      </Form>
    </div>}
  </article>;
}

createRoot(document.getElementById('root')!).render(<LocaleProvider><App/></LocaleProvider>);
