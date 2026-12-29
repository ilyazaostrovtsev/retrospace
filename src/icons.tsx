const paths = {
  sparkle: 'M10 4Q11 12 18 13Q11 14 10 22Q9 14 2 13Q9 12 10 4ZM19 2v6m-3-3h6',
  history: 'M3 12a9 9 0 1 1 2.6 6.4M3 5v7h7m2-5v5l3 2',
  layers: 'm3 7 9-5 9 5-9 5-9-5Zm0 5 9 5 9-5m-18 5 9 5 9-5',
  chevronDown: 'm6 9 6 6 6-6',
  star: 'm12 3 2.8 5.7 6.3.9-4.5 4.4 1 6.2-5.6-2.9-5.6 2.9 1-6.2L3 9.6l6.3-.9L12 3Z',
  grid: 'M4 5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1Zm10 0a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1ZM4 15a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1Zm10 0a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1Z',
  list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  search: 'm20 20-4-4M18 11a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z',
  focus: 'M9 4H6a2 2 0 0 0-2 2v3m11-5h3a2 2 0 0 1 2 2v3M4 15v3a2 2 0 0 0 2 2h3m11-5v3a2 2 0 0 1-2 2h-3',
  width: 'M2 5v14M22 5v14M5 12h14M8 9l-3 3 3 3m8-6 3 3-3 3',
  density: 'M4 3h16M4 21h16M12 6v12m-3-9 3-3 3 3m-6 6 3 3 3-3',
  down: 'M12 4v16m-6-6 6 6 6-6',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 7v5l3 2',
  rows: 'M5 6h14M5 12h14M5 18h14',
  settings: 'M4 7h5m4 0h7M4 17h10m4 0h2M9 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0Zm5 10a2 2 0 1 0 4 0 2 2 0 1 0-4 0Z',
  check: 'm5 12 4 4L19 6',
  play: 'm8 5 11 7-11 7Z',
  pause: 'M8 5v14m8-14v14',
  stop: 'M6 6h12v12H6z',
  archive: 'M4 8h16m-14 0v11h12V8M4 4h16v4H4zm6 8h4',
  reset: 'M4 11a8 8 0 1 1 2.3 6M4 5v6h6',
  close: 'm6 6 12 12M18 6 6 18',
  edit: 'm13 6 5 5M4 20l5-.8L20 8.2a2 2 0 0 0 0-2.8l-1.4-1.4a2 2 0 0 0-2.8 0L4.8 15Z',
  palette: 'M12 3a9 9 0 0 0 0 18h1a2 2 0 0 0 1.4-3.4 1.5 1.5 0 0 1 1.1-2.6H18a3 3 0 0 0 3-3 9 9 0 0 0-9-9ZM7 11h.01M10 7h.01m4 0h.01M17 10h.01',
  globe: 'M3 12h18m-9 9a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0 0c2.3 0 4-4 4-9s-1.7-9-4-9-4 4-4 9 1.7 9 4 9Z',
  left: 'M20 12H4m6-6-6 6 6 6',
  right: 'M4 12h16m-6-6 6 6-6 6',
  up: 'M12 20V4m-6 6 6-6 6 6',
  open: 'M7 17 17 7M7 7h10v10',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  moreVertical: 'M12 5h.01M12 12h.01M12 19h.01',
  plus: 'M5 12h14M12 5v14',
  grip: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01',
  merge: 'M4 5h3a5 5 0 0 1 4 2l2 3a5 5 0 0 0 4 2h3M4 19h3a5 5 0 0 0 4-2l2-3a5 5 0 0 1 4-2m-1-4 4 4-4 4',
  split: 'M4 12h3a5 5 0 0 0 4-2l2-3a5 5 0 0 1 4-2h3M7 12a5 5 0 0 1 4 2l2 3a5 5 0 0 0 4 2h3M17 2l3 3-3 3m0 8 3 3-3 3',
  vote: 'm8 12 3 3 5-6M6 4h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z',
  comment: 'M20 11.5a8 8 0 0 1-8 8H5l1.5-3.5a8 8 0 1 1 13.5-4.5Z',
  trash: 'M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M6 7l1 12a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-12m-8 4v5m4-5v5',
  bell: 'M6 9a6 6 0 1 1 12 0c0 3 .7 4.5 2 6H4c1.3-1.5 2-3 2-6Zm4 10a2.2 2.2 0 0 0 4 0',
  bellOff: 'm4 4 16 16M7 7a6 6 0 0 0-1 3c0 2-.7 3.5-2 5h11m3-2a10 10 0 0 1 0-3 6 6 0 0 0-8-6m0 15a2.2 2.2 0 0 0 4 0',
} as const;

export function StudioIcon({name}:{name:keyof typeof paths}) {
  return <svg className="studio-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={paths[name]}/>
  </svg>;
}
