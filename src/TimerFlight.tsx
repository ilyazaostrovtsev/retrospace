import { useLayoutEffect, useRef, type CSSProperties } from 'react';
import { useLocale } from './locale';
import './flight.css';

export function TimerFlight({duration,remaining,paused}:{
  duration:number|null; remaining:number; paused:boolean;
}) {
  const {t}=useLocale();
  const track=useRef<HTMLDivElement>(null);
  const sparkles=useRef<SVGSVGElement>(null);
  const flying=useRef(false);
  const elapsed=duration ? Math.max(0,duration-remaining) : 0;
  const progress=duration ? elapsed/duration : 0;
  const state=!duration?'idle':paused?'paused':remaining?'running':'arrived';

  // Celebrate only a live arrival, never an old timer on page load.
  useLayoutEffect(()=>{
    const justLanded=flying.current && state==='arrived';
    flying.current=state==='running';
    if(!justLanded || matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const burst=sparkles.current?.animate([
      {transform:'scale(.3)',opacity:0},
      {transform:'scale(.8)',opacity:1,offset:.35},
      {transform:'scale(1)',opacity:0}
    ],{duration:900,easing:'ease-out'});
    return ()=>burst?.cancel();
  },[state]);

  // Let the browser interpolate. Seek only on joining, resuming or clock drift.
  useLayoutEffect(()=>{
    if(state!=='running')return;
    for(const element of track.current?.children ?? []){
      for(const motion of element.getAnimations()){
        if(Math.abs(Number(motion.currentTime)-elapsed)>80) motion.currentTime=elapsed;
      }
    }
  },[state,elapsed,duration]);

  return <div className="flight" data-state={state} data-urgent={state==='running' && remaining<=30000}
    role="progressbar" aria-label={t("Прогресс таймера")} aria-valuenow={Math.floor(progress*100)}
    style={{'--progress':progress,'--duration':(duration??0)+'ms'} as CSSProperties}>
    <svg className="flight-home" viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="16" cy="16" r="13" fill="#418be4" stroke="#9ceaff" strokeWidth="1.5"/>
      <path fill="#79eccb" d="M5 10Q9 2 19 4l-2 4-5 1-1 4-4 1Zm7 5 6-1 5 4-4 3-3 6-2-6-4-3Zm11-6 3-1 2 6-3 1Z"/>
      <path fill="#342574" opacity=".42" d="M21 4a13 13 0 1 1-17 17Q23 27 21 4"/>
      <path d="M7 10q3-5 9-5" fill="none" stroke="white" strokeLinecap="round" opacity=".7"/>
    </svg>
    <div className="flight-track" ref={track}>
      <div className="flight-trail"/>
      <div className="flight-position">
        <svg className="flight-ship" viewBox="0 0 64 36" aria-hidden="true">
          <g className="flight-flame">
            <path fill="#ff914a" d="M24 13Q14 11 1 18q13 7 23 5Z"/>
            <path fill="#fff49c" d="M24 15 9 18l15 3Z"/>
          </g>
          <path fill="#6874b7" d="M21 11h9v14h-9z"/>
          <path fill="#ff667a" stroke="#ff9c88" d="M25 14 17 2q17-1 24 10v12q-7 11-24 10l8-12Z"/>
          <path fill="#e1efff" d="M26 10Q48 4 63 18 48 32 26 26Z"/>
          <path fill="#a2adf3" d="M26 21q21 4 37-3Q48 32 26 26Z"/>
          <path fill="#ff667a" d="M52 11q6 2 11 7-5 5-11 7Z"/>
          <circle cx="42" cy="18" r="6" fill="#333468"/>
          <circle cx="42" cy="18" r="4.3" fill="#52d9fc"/>
          <circle cx="43" cy="16.5" r="1.6" fill="white"/>
          <path fill="#ec536e" d="M33 18 19 16v4Z"/>
        </svg>
      </div>
    </div>
    <svg className="flight-goal" viewBox="0 0 44 36" aria-hidden="true">
      <g transform="rotate(-23 22 18)">
        <ellipse cx="22" cy="18" rx="21" ry="5" stroke="#b09aee" strokeWidth="2" fill="none"/>
        <circle cx="22" cy="18" r="13" fill="#aa82f7"/>
        <path fill="#ffb5a7" d="M10 13a13 13 0 0 1 24 0q-10 4-24 0"/>
        <path fill="#714fbe" d="M10 22q16 4 24-9a13 13 0 0 1-24 9"/>
        <path d="M1 18c0 7 42 7 42 0" fill="none" stroke="#ffdc99" strokeWidth="2.5"/>
      </g>
      <path fill="#fff5be" d="M35 0q0 6 6 6-6 0-6 6 0-6-6-6 6 0 6-6"/>
    </svg>
    <svg ref={sparkles} className="flight-sparkles" viewBox="0 0 74 36" aria-hidden="true">
      <path fill="#ffc650" d="M32 0q1 6 6 6-5 0-6 6-1-6-6-6 5 0 6-6M66 21q1 5 5 5-4 0-5 5-1-5-5-5 4 0 5-5M8 25q1 4 4 4-3 0-4 4-1-4-4-4 3 0 4-4"/>
      <path fill="#60dcfa" d="M31 24q1 5 5 5-4 0-5 5-1-5-5-5 4 0 5-5M15 3q1 4 4 4-3 0-4 4-1-4-4-4 3 0 4-4"/>
    </svg>
  </div>;
}
