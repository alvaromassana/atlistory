// Inline SVG icons. The strings are fixed and written here: no data ever goes through them.
const line = (body) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;

const ICONS = {
  menu: line('<path d="M4 7h16M4 12h16M4 17h16"/>'),
  plus: line('<path d="M12 5v14M5 12h14"/>'),
  minus: line('<path d="M5 12h14"/>'),
  close: line('<path d="M6 6l12 12M18 6L6 18"/>'),
  back: line('<path d="M15 5l-7 7 7 7"/>'),
  next: line('<path d="M9 5l7 7-7 7"/>'),
  search: line('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>'),
  play: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false"><path d="M8 5.5v13l11-6.5z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false"><path d="M7 5h3.6v14H7zM13.4 5H17v14h-3.6z"/></svg>',
  prev: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false"><path d="M6 5h2.4v14H6zM19 5.5v13L9.5 12z"/></svg>',
  forward: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false"><path d="M15.600 5H18v14h-2.4zM5 5.500v13l9.500-6.500z"/></svg>',
  map: line('<path d="M9 4L3.5 6v14L9 18l6 2 5.5-2V4L15 6 9 4zM9 4v14M15 6v14"/>'),
  sound: line('<path d="M4 9.5v5h3.5L12 18.5v-13L7.500 9.500H4zM15.500 9a4 4 0 010 6M18 6.500a7.500 7.500 0 010 11"/>'),
  stop: line('<rect x="6.500" y="6.500" width="11" height="11" rx="1.500"/>'),
  cite: line('<path d="M6 17c2 0 3.500-1.500 3.500-4V7H4v6h3M15 17c2 0 3.500-1.500 3.500-4V7H13v6h3"/>'),
  share: line('<circle cx="17.500" cy="5.500" r="2.500"/><circle cx="6.500" cy="12" r="2.500"/><circle cx="17.500" cy="18.500" r="2.500"/><path d="M8.800 10.800l6.400-4M8.800 13.200l6.400 4"/>'),
  flag: line('<path d="M5 21V4M5 5h12l-2.500 4L17 13H5"/>'),
  key: line('<path d="M4 6h3M11 6h9M4 12h3M11 12h9M4 18h3M11 18h9"/>'),
  help: line('<circle cx="12" cy="12" r="9"/><path d="M9.500 9.500a2.600 2.600 0 015 .8c0 1.700-2.500 2-2.500 3.700M12 17.500v.1"/>'),
  book: line('<path d="M12 6c-2-1.500-5-2-8-1.500v14c3-.5 6 0 8 1.500 2-1.500 5-2 8-1.500v-14c-3-.5-6 0-8 1.500zM12 6v14"/>'),
  pin: line('<path d="M12 21s6.500-6 6.500-11.500a6.500 6.500 0 00-13 0C5.500 15 12 21 12 21z"/><circle cx="12" cy="9.500" r="2.300"/>'),
  sources: line('<path d="M7 4h10v16l-5-3.500L7 20z"/>'),
  scales: line('<path d="M12 4v16M7 20h10M4 7h16M7 7l-3 6h6zM17 7l-3 6h6z"/>'),
  teach: line('<path d="M3 9l9-4 9 4-9 4zM7 11v5c3 2.500 7 2.500 10 0v-5M21 9v6"/>'),
  info: line('<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.500v.1"/>'),
  sliders: line('<path d="M4 8h9M17 8h3M4 16h3M11 16h9"/><circle cx="15" cy="8" r="2.200"/><circle cx="9" cy="16" r="2.200"/>'),
  globe: line('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>'),
  lock: line('<rect x="5" y="10.500" width="14" height="10" rx="2"/><path d="M8 10.500V8a4 4 0 018 0v2.500"/>'),
  star: line('<path d="M12 4l2.300 5 5.200.6-3.900 3.600 1.100 5.300L12 15.800 7.300 18.500l1.100-5.300L4.500 9.600 9.700 9z"/>'),
  cookie: line('<path d="M20.500 12.500A8.500 8.500 0 1111.500 3.500c0 2 1.500 3.500 3.500 3.500 0 2 1.500 3.500 3.500 3.500 0 1 .8 2 2 2z"/><path d="M9 10v.1M9 15v.1M14 14v.1"/>'),
  brand: '<svg viewBox="0 0 40 40" aria-hidden="true" focusable="false"><circle cx="20" cy="20" r="11" fill="#e6d5ae"/><path d="M13 15c3-3 7-1 8 1s5 1 6 3-2 3-3 5-1 5-4 5-2-4-4-6-6-5-3-8z" fill="#8d6b2c" opacity=".75"/><g fill="none" stroke="#c8a052" stroke-width="1.6"><ellipse cx="20" cy="20" rx="17.500" ry="6.500" transform="rotate(-24 20 20)"/><circle cx="20" cy="20" r="15" opacity=".55"/></g></svg>',
};

export function icon(name) {
  const template = document.createElement('template');
  template.innerHTML = ICONS[name] || ICONS.info;
  return template.content.firstElementChild;
}
