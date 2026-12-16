import {useEffect,useState} from 'react';
import {useLocale} from './locale';
import media from '../server/media.json';

type Item = {id:string;title:string;url:string;preview:string};
type Rendition = {url?:string};
type Result = {id:string;title?:string;images?:Record<string,Rendition>};

function allowed(value?:string):value is string {
  if(!value || value.length>1024 || !URL.canParse(value))return false;
  const url=new URL(value);
  return url.origin==='https://'+url.hostname && url.hostname.endsWith('.giphy.com') &&
    media.hosts.includes(url.hostname) && !url.username && !url.password && /\.gif$/i.test(url.pathname);
}

function item(result:Result):Item[] {
  const images=result.images;
  const url=images?.fixed_width?.url ?? images?.original?.url;
  if(!allowed(url))return [];
  const preview=matchMedia('(prefers-reduced-motion: reduce)').matches ?
    images?.fixed_width_still?.url : images?.fixed_width_small?.url;
  return [{id:result.id,title:result.title || 'GIF',url,preview:allowed(preview)?preview:url}];
}

export function GiphyResults({apiKey,query,choose}:{apiKey:string;query:string;choose:(gif:string)=>void}) {
  const {t,locale}=useLocale();
  const [results,setResults]=useState<Item[]>([]);
  const [error,setError]=useState('');
  const [offset,setOffset]=useState(0);
  const [next,setNext]=useState<number|null>(null);
  const [loading,setLoading]=useState(true);
  useEffect(()=>{
    const controller=new AbortController();
    const timer=window.setTimeout(async()=>{
      const timeout=window.setTimeout(()=>controller.abort(),10000);
      try {
        const params=new URLSearchParams({api_key:apiKey,q:query,lang:locale,rating:'pg',
          limit:'12',offset:String(offset)});
        const response=await fetch('https://api.giphy.com/v1/gifs/search?'+params,{
          signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store'
        });
        if(!response.ok)throw new Error(response.status===429?'limit':'api');
        const {data,pagination}=await response.json();
        if(!Array.isArray(data))throw new Error('api');
        const page=data.flatMap(item);
        if(controller.signal.aborted)return;
        setResults(old=>offset?[...old,...page]:page);
        const end=offset+data.length;
        setNext(data.length && end<pagination?.total_count && end<=4999 ? end : null);
      } catch(e) {
        if(!disposed)setError(e instanceof Error && e.message==='limit' ?
          'Лимит GIPHY исчерпан. Попробуйте позже.' : 'Поиск GIPHY недоступен. Попробуйте позже.');
      } finally {
        window.clearTimeout(timeout);
        if(!disposed)setLoading(false);
      }
    },offset?0:450);
    let disposed=false;
    return ()=>{disposed=true;window.clearTimeout(timer);controller.abort();};
  },[apiKey,query,locale,offset]);
  return <section className="giphy-results">
    <strong lang="en">Powered by GIPHY</strong>
    <div className="gif-grid">{results.map((gif,index)=>
      <button type="button" key={gif.id+':'+index} aria-label={gif.title} onClick={()=>choose(gif.url)}>
        <img src={gif.preview} loading="lazy" decoding="async" referrerPolicy="no-referrer" alt=""/>
      </button>)}</div>
    <div role="status">{loading?t("Загрузка…"):error?t(error):!results.length?t("Ничего не найдено") : null}</div>
    {!loading && !error && next!==null && <button type="button" className="gif-attach"
      onClick={()=>{setLoading(true);setOffset(next);}}>{t("Показать ещё")}</button>}
  </section>;
}
