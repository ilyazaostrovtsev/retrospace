import animals from '../server/animals.json';

export type AnimalId = keyof typeof animals;
const ink='#302435', cream='#fff4dc', pink='#ff979f', cocoa='#90492f';
const colors:Record<AnimalId,[string,string]>={
  fox:['#88ddce','#ff883b'],panda:['#cca8fc','#fff9ec'],rabbit:['#ffafc8','#fff9f7'],
  cat:['#9ccfff','#ffcf69'],dog:['#a4e7a4','#ffdd97'],bear:['#f9d782','#c8804f'],
  frog:['#b8e4ff','#87dd61'],penguin:['#ffad94','#314265'],pig:['#9ce3d3','#ffbdc7'],
  koala:['#edbeff','#acbdd2'],owl:['#ffdf89','#ac6250'],tiger:['#9ddcd8','#ffac38'],
  mouse:['#ffbea6','#c8c0de'],lion:['#b7d9ff','#ffce60'],chick:['#ffa6bf','#ffe755'],
  raccoon:['#c3ef99','#a1b3c1'],monkey:['#94dcef','#965238'],seal:['#7fcbdc','#f0f8ff'],
  deer:['#ffe0a2','#cf7849'],hedgehog:['#9dddb1','#ffe1b4']
};

export function Animal({id,label}:{id:AnimalId;label:string}) {
  const [bg,fur]=colors[id];
  const bird=['chick','owl','penguin'].includes(id);
  const ears=({fox:fur,cat:fur,raccoon:ink,owl:fur,pig:'#ee829d'} as Partial<Record<AnimalId,string>>)[id];
  const round=({bear:fur,panda:ink,koala:fur,mouse:fur,tiger:ink,monkey:fur} as Partial<Record<AnimalId,string>>)[id];
  const mirror=[1,-1];
  return <svg viewBox="0 0 64 64" role="img" aria-label={label} data-animal={id}>
    <circle cx="32" cy="32" r="32" fill={bg}/>
    {id==='lion' && <circle cx="32" cy="33" r="30" fill="#e36b29" stroke="#fc8f29" strokeWidth="4" strokeDasharray="9 3"/>}
    {id==='hedgehog' && <path fill="#734334" d="M3 42 0 28l7 1-3-12 9 2 1-12 9 5 5-12 7 11 8-8 2 12 11-3-1 12 9 1-6 19Z"/>}
    {mirror.map(side=><g key={side} transform={side===1?'':'translate(64 0) scale(-1 1)'}>
      {ears && <path fill={ears} d="M8 32Q4 3 12 8L29 21Z"/>}
      {ears && <path fill={id==='fox'?cocoa:pink} d="M11 25 11 13 22 21Z"/>}
      {round && <><circle cx={id==='monkey'?7:14} cy={id==='monkey'?33:20} r={['koala','mouse'].includes(id)?13:10} fill={round}/>
        {id!=='panda' && <circle cx={id==='monkey'?7:14} cy={id==='monkey'?33:20} r="7" fill={id==='koala'?cream:pink}/>}</>}
      {id==='rabbit' && <><ellipse cx="22" cy="18" rx="8" ry="17" fill={fur}/><ellipse cx="22" cy="17" rx="4" ry="12" fill={pink}/></>}
      {id==='dog' && <ellipse cx="11" cy="32" rx="9" ry="17" fill={cocoa} transform="rotate(15 11 32)"/>}
      {id==='deer' && <><path d="M24 24 16 7m4 8-9-2" fill="none" stroke="#764333" strokeWidth="4" strokeLinecap="round"/>
        <ellipse cx="11" cy="26" rx="9" ry="6" fill={fur}/></>}
      {id==='frog' && <circle cx="19" cy="22" r="12" fill={fur}/>}
    </g>)}
    <rect x={id==='lion'?11:7} y={id==='rabbit'?22:id==='penguin'?8:16} width={id==='lion'?42:50}
      height={id==='rabbit'?36:id==='penguin'?51:42} rx="21" fill={fur}/>
    {id==='chick' && <path d="M25 19Q16 3 32 13Q46 1 36 20" fill={fur}/>}
    {id==='fox' && <path d="M7 34Q22 32 32 47Q42 32 57 34Q57 58 32 58T7 34" fill={cream}/>}
    {id==='penguin' && <path fill={cream} d="M12 41Q12 11 32 25Q52 11 52 41Q52 58 32 59Q12 58 12 41"/>}
    {id==='dog' && <ellipse cx="20" cy="31" rx="11" ry="13" fill="#ce8248"/>}
    {['tiger','cat'].includes(id) && <path d="M28 16h8l-4 12ZM18 18l6-2 1 9ZM46 18l-6-2-1 9Z" fill={id==='tiger'?ink:'#e98732'}/>}
    {['bear','dog','lion','tiger','monkey','deer','raccoon'].includes(id) && <ellipse cx="32" cy="46" rx="14" ry="11" fill={cream}/>}
    {mirror.map(side=>{
      const y=id==='frog'?22:35;
      return <g key={side} transform={side===1?'':'translate(64 0) scale(-1 1)'}>
        {id==='panda' && <ellipse cx="20" cy="35" rx="9" ry="11" transform="rotate(28 20 35)" fill="#443849"/>}
        {id==='raccoon' && <path fill="#384054" d="M7 30Q22 22 29 36Q19 50 7 37Z"/>}
        {['frog','owl','monkey'].includes(id) && <circle cx="20" cy={y} r={id==='frog'?8:12} fill={cream}/>}
        {id==='deer' && <path stroke={cream} strokeWidth="4" strokeLinecap="round" d="M19 26h.1M26 21h.1"/>}
        {id==='tiger' && <path fill={ink} d="M7 32l7 3-7 3Zm1 10 8 1-6 4Z"/>}
        <ellipse cx="20" cy={y} rx={id==='owl'?6:4.2} ry={id==='owl'?7:5} fill={ink}/>
        <circle cx="18.8" cy={y-1.6} r="1.6" fill="white"/>
        <ellipse cx="15" cy={id==='frog'?34:43} rx="4" ry="2.6" fill={pink}/>
        {['cat','seal'].includes(id) && <path d="M14 43 4 41m10 5L6 49" stroke={ink} strokeWidth="2" strokeLinecap="round"/>}
      </g>;
    })}
    {bird ? <path d="M24 42 32 38 40 42 32 49Z" fill="#ff8828"/> :
      id==='pig' ? <><ellipse cx="32" cy="45" rx="11" ry="8" fill="#e67991"/><path d="M28 44v2m8-2v2" stroke="#8a3d54" strokeWidth="3" strokeLinecap="round"/></> :
      id==='frog' ? <path d="M21 39Q32 51 43 39" stroke={ink} strokeWidth="3" strokeLinecap="round" fill="none"/> :
      <><path d="M24 46q4 6 8-1 4 7 8 1M32 45v-3" stroke={ink} strokeWidth="2.5" strokeLinecap="round" fill="none"/>
        <ellipse cx="32" cy="40" rx={id==='koala'?6:4.5} ry={id==='koala'?8:3.5} fill={['rabbit','mouse','cat'].includes(id)?'#e57080':ink}/></>}
  </svg>;
}
