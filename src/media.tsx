import {GiphyResults} from './GiphyResults';
import {useEffect,useRef,useState} from 'react';
import {useLocale} from './locale';
import {StudioIcon} from './icons';
import media from '../server/media.json';

export type Background = {name?:string;version?:string;hue:number};
const gifs:Record<string,string> = media.gifs;

export function Gif({value}:{value?:string}) {
  const {t} = useLocale();
  const [failed,setFailed] = useState('');
  const [playing,setPlaying] = useState(()=>!matchMedia('(prefers-reduced-motion: reduce)').matches);
  if(!value) return null;
  if(failed===value) return <small>{t("GIF недоступна")}</small>;
  const local = Object.hasOwn(gifs,value);
  return <button type="button" className="gif-player" title={t(playing?"Скрыть GIF":"Показать GIF")}
    onClick={()=>setPlaying(!playing)}>
    {playing ? <img loading="lazy" decoding="async" referrerPolicy="no-referrer"
      src={local?'/gifs/'+value+'.gif':value} alt={local?t(gifs[value]):'GIF'} onError={()=>setFailed(value)}/>
      : t("Показать GIF")}
  </button>;
}

export function GifField({initial='',apiKey}:{initial?:string;apiKey?:string}) {
  const {t} = useLocale();
  const [value,setValue] = useState(initial);
  const [open,setOpen]=useState(false);
  const [localOnly,setLocalOnly]=useState(false);
  const [query,setQuery] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const field = useRef<HTMLInputElement>(null);
  useEffect(()=>{
    const form=field.current?.form;
    const reset=()=>setValue(initial);
    form?.addEventListener('reset',reset);
    return ()=>form?.removeEventListener('reset',reset);
  },[initial]);
  const choose=(gif:string)=>{setValue(gif);dialog.current?.close();};
  const shared=query.trim().match(/^https:\/\/(?:www\.)?giphy\.com\/gifs\/(?:[\w-]+-)?([A-Za-z0-9]+)(?:[?#].*)?$/i);
  const link=shared ? 'https://media.giphy.com/media/'+shared[1]+'/giphy.gif' : query.trim();
  const url=URL.canParse?.(link) && new URL(link);
  const valid=url && media.hosts.includes(url.hostname) && url.origin==='https://'+url.hostname &&
    !url.username && !url.password && /\.gif$/i.test(url.pathname);
  const search=apiKey && !localOnly;
  const looksLikeLink=/^(?:[a-z]+:|www\.|\/)/i.test(link);
  const placeholder=t(search?"Поиск в GIPHY":"Поиск или ссылка на GIF");
  return <div className="gif-field">
    <input type="hidden" name="gif" value={value} ref={field}/>
    <button type="button" className="gif-trigger" aria-label={t("Добавить GIF")} onClick={()=>{
      setQuery('');setLocalOnly(false);setOpen(true);dialog.current?.showModal();
      dialog.current?.querySelector('input')?.focus();
    }}>GIF</button>
    {value && <><Gif key={value} value={value}/><button type="button" aria-label={t("Убрать GIF")} onClick={()=>choose('')}><StudioIcon name="close"/></button></>}
    <dialog onClose={()=>setOpen(false)} className="home-dialog gif-picker" ref={dialog} aria-label={t("Добавить GIF")}>
      <header><strong>{t("Добавить GIF")}</strong><button type="button" aria-label={t("Закрыть")} onClick={()=>dialog.current?.close()}><StudioIcon name="close"/></button></header>
      <input type="search" value={query} maxLength={1024} placeholder={placeholder} aria-label={placeholder}
        onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();if(valid)choose(link);}}}/>
      {open && (valid ? <button type="button" className="gif-attach" onClick={()=>choose(link)}>{t("Вставить GIF")}</button> :
        looksLikeLink ? <small>{t("Нужна прямая ссылка на GIF с GIPHY или Tenor")}</small> :
        search && link ? (link.length>50 ? <small>{t("До 50 символов для поиска")}</small> :
          <GiphyResults key={link} query={link} apiKey={apiKey} choose={choose}/>) :
        <div className="gif-grid">{Object.entries(gifs).filter(([id,label])=>
          (id+' '+t(label)).toLowerCase().includes(link.toLowerCase())).map(([id,label])=>
            <button type="button" key={id} onClick={()=>choose(id)} aria-label={t(label)}>
              <picture><source media="(prefers-reduced-motion: reduce)" srcSet={'/gifs/'+id+'.webp'}/>
              <img src={'/gifs/'+id+'.gif'} alt=""/></picture>{t(label)}
            </button>)}</div>)}
      {apiKey ? <button type="button" className="gif-attach" onClick={()=>setLocalOnly(v=>!v)}>
        {t(localOnly?"Поиск в GIPHY":"Встроенные GIF")}
      </button> : <small>{t("Поиск по подборке. Для внешней GIF вставьте прямую ссылку .gif с GIPHY или Tenor.")}</small>}
    </dialog>
  </div>;
}

// Pick the strongest cluster of saturated pixels, ignoring neutral highlights.
function dominantHue(ctx:CanvasRenderingContext2D) {
  const pixels=ctx.getImageData(0,0,ctx.canvas.width,ctx.canvas.height).data;
  const bins=Array<number>(36).fill(0);
  for(let i=0;i<pixels.length;i+=124){
    const r=pixels[i],g=pixels[i+1],b=pixels[i+2];
    const max=Math.max(r,g,b),delta=max-Math.min(r,g,b);
    if(delta<20)continue;
    const sector=max===r?(g-b)/delta:max===g?2+(b-r)/delta:4+(r-g)/delta;
    bins[Math.round((sector+6)*6)%36]+=delta;
  }
  const peak=Math.max(...bins);
  return peak?bins.indexOf(peak)*10:210;
}

async function prepare(file:File) {
  if(file.size>12*1024*1024 || !['image/jpeg','image/webp','image/png'].includes(file.type))
    throw new Error('Выберите JPG, PNG или WebP до 12 МБ');
  const bitmap=await createImageBitmap(file).catch(()=>{throw new Error('Недопустимое изображение');});
  try {
    const canvas=document.createElement('canvas');
    const scale=Math.min(1,2048/Math.max(bitmap.width,bitmap.height));
    canvas.width=Math.max(1,Math.round(bitmap.width*scale));
    canvas.height=Math.max(1,Math.round(bitmap.height*scale));
    const ctx=canvas.getContext('2d')!;
    ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
    for(const quality of [.84,.68,.5,.32]){
      const data=canvas.toDataURL('image/jpeg',quality).split(',')[1];
      if(data.length<=640000)return {data,hue:dominantHue(ctx)};
    }
    throw new Error('Изображение слишком большое');
  } finally { bitmap.close(); }
}

export function BackgroundPicker({current,select,upload}:{
  current:Background|null;
  select:(scene:string|null)=>Promise<unknown>;
  upload:(chunk:object)=>Promise<unknown>;
}) {
  const {t}=useLocale();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const file=useRef<HTMLInputElement>(null);
  async function run(work:()=>Promise<unknown>) {
    setBusy(true);setError('');
    try {await work();}
    catch(e){setError(e instanceof Error?t(e.message):t("Ошибка запроса"));}
    finally {setBusy(false);}
  }
  return <section className="panel controls">
    <h2>{t("Фон доски")}</h2>
    <p className="muted">{t("Фон и цветовые акценты видны всем участникам.")}</p>
    <fieldset disabled={busy}>
      <div className="scene-tools">
        <button type="button" aria-pressed={!!current?.version} onClick={()=>file.current?.click()}>{t("Загрузить фон")}</button>
        <input hidden ref={file} type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>{
          const image=e.target.files?.[0];e.target.value='';
          if(image)void run(async()=>{
            const {data,hue}=await prepare(image);
            const token=Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
            for(let offset=0;offset<data.length;offset+=30000){
              await upload({token,offset,hue,chunk:data.slice(offset,offset+30000),last:offset+30000>=data.length});
            }
          });
        }}/>
        <button type="button" aria-pressed={!current} onClick={()=>run(()=>select(null))}>{t("Без фона")}</button>
      </div>
      {busy && <small role="status">{t("Загрузка…")}</small>}
      {error && <span className="error" role="alert">{error}</span>}
      <div className="scene-grid">{Object.entries(media.scenes).map(([name,[label]])=>
        <button type="button" key={name} aria-pressed={current?.name===name} onClick={()=>run(()=>select(name))}>
          <img loading="lazy" src={'/scenes/'+name+'.webp'} alt=""/>{t(String(label))}
        </button>)}</div>
    </fieldset>
  </section>;
}
