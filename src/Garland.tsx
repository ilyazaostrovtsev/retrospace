import type { CSSProperties } from 'react';
import './garland.css';

// Six sockets on each quadratic span. Repeat the whole string, not a single bulb.
const spans = [
  { sag:8, colors:'abcada' },
  { sag:6, colors:'cbadbc' },
  { sag:7.5, colors:'dabaca' },
  { sag:7, colors:'bcadcb' },
];
const width=216;
const stars=[2,10,15,20];

export const garland = (
  <svg className="garland" aria-hidden="true" focusable="false" width="100%" height="32">
    <defs>
      {['a','b','c','d'].map(tone=>
        <radialGradient key={tone} id={'halo-'+tone}>
          <stop stopColor={'var(--bulb-'+tone+')'} stopOpacity=".95"/>
          <stop offset=".35" stopColor={'var(--bulb-'+tone+')'} stopOpacity=".48"/>
          <stop offset="1" stopColor={'var(--bulb-'+tone+')'} stopOpacity="0"/>
        </radialGradient>
      )}
      <linearGradient id="glass" x2="0" y2="1">
        <stop stopColor="#422a44" stopOpacity=".52"/>
        <stop offset=".38" stopColor="#fff" stopOpacity=".12"/>
        <stop offset=".8" stopColor="#fff" stopOpacity=".56"/>
        <stop offset="1" stopColor="#fff" stopOpacity=".2"/>
      </linearGradient>
      <path id="bulb" d="M-1.9 2.4Q-4 5-2.6 8Q0 11.6 2.6 8Q4 5 1.9 2.4Z"/>
      <path id="star-bulb" d="m0 1.8 1.7 3.4 3.9.55-2.8 2.7.65 3.85L0 10.5l-3.45 1.8.65-3.85-2.8-2.7 3.9-.55Z"/>
      <pattern id="holiday-string" patternUnits="userSpaceOnUse" width={width*spans.length} height="32">
        {spans.map(({sag,colors},span)=>
          <g key={span} transform={'translate('+span*width+' 0)'}>
            <path d={'M0 1q108 '+2*sag+' 216 0'} stroke="var(--wire)" strokeWidth="1.25" fill="none"/>
            {[...colors].map((tone,i)=>{
              const n=span*colors.length+i;
              const t=(i+.5)/colors.length;
              const star=stars.includes(n);
              const shape=star?'#star-bulb':'#bulb';
              return <g key={i} transform={`translate(${width*t} ${1+4*sag*t*(1-t)}) rotate(${(n*13)%17-8})`}
                style={{'--phase':(n-24)*.22+'s','--glint':-(n*1.73%6)+'s'} as CSSProperties}>
                <g className={star?'bulb-pendant':undefined}>
                  <path d="M-1.7 0h3.4v3h-3.4Z" fill="#534d46"/>
                  <path d="M-2 2h4" stroke="#d4ae70"/>
                  <use href={shape} fill={'var(--bulb-'+tone+')'}/>
                  <use href={shape} fill="url(#glass)"/>
                  <g className="bulb-light">
                    <circle cy="6" r={star?18:16} fill={'url(#halo-'+tone+')'}/>
                    <use href={shape} fill="#fffbe0" opacity=".7"/>
                  </g>
                  <path d="M-1.5 5l.45-1" stroke="#fff" strokeWidth="1.25" strokeLinecap="round"/>
                  <path className="bulb-glint" fill="#fffdec" d="M0-2Q.6 6 8 6.5.6 7 0 15q-.6-8-8-8.5Q-.6 6 0-2"/>
                </g>
              </g>;
            })}
          </g>
        )}
      </pattern>
    </defs>
    <rect width="100%" height="32" fill="url(#holiday-string)"/>
  </svg>
);
