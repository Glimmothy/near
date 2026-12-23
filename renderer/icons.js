// Inline stroke icons (24px grid)
window.ICONS = (() => {
  const p = (d, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" ${extra}>${d}</svg>`;
  return {
    logo: `<svg viewBox="0 0 32 32"><path d="M5 27V5h4.5l13 15.5V5H27v22h-4.5L9.5 11.5V27z" fill="#f2f2f2"/><path d="M22.5 5H27L9.5 27H5z" fill="#f2f2f2" opacity=".55"/></svg>`,
    snow: p('<path d="M12 2v20M4.9 6.5l14.2 11M19.1 6.5L4.9 17.5M9 4l3 2 3-2M9 20l3-2 3 2"/>'),
    link: p('<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>'),
    mouse: p('<rect x="6" y="3" width="12" height="18" rx="6"/><path d="M12 7v4"/>'),
    min: p('<path d="M5 12h14"/>'), max: p('<rect x="5" y="5" width="14" height="14" rx="1.5"/>'), x: p('<path d="M6 6l12 12M18 6L6 18"/>'),
    ps: p('<path d="M9 4v15l4 1.5V7.5c0-1 .7-1.4 1.4-1 1.3.6 1.4 2.3.6 3.5"/><path d="M13 17l6-2c1-.4 1-1.3 0-1.7-1.6-.6-3.6 0-6 .8M9 16.5L4 18c-1 .4-.6 1.3.6 1.5 1.3.2 2.8 0 4.4-.6"/>'),
    xbox: p('<circle cx="12" cy="12" r="9"/><path d="M7 5.5c3 1.5 6 5 8 9.5M17 5.5c-3 1.5-6 5-8 9.5"/>'),
    keyboard: p('<rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>'),
    gear: p('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
    help: p('<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 0 1 4.9.8c0 1.7-2.4 2.2-2.4 3.7M12 17h.01"/>'),
    lock: p('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'),
    plus: p('<path d="M12 5v14M5 12h14"/>'), trash: p('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'),
    key: p('<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 10h2M11 10h2M15 10h2M8 14h8"/>'),
    pad: p('<path d="M6 8h12a4 4 0 0 1 4 4.5l-.6 3.6a2.5 2.5 0 0 1-4.3 1.2L15 15H9l-2.1 2.3a2.5 2.5 0 0 1-4.3-1.2L2 12.5A4 4 0 0 1 6 8z"/><path d="M7 11v3M5.5 12.5h3M16 11.5h.01M18 13.5h.01"/>'),
    clock: p('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
    copy: p('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>'),
    reset: p('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>'),
    down: p('<path d="M6 9l6 6 6-6"/>'), up: p('<path d="M6 15l6-6 6 6"/>'),
    bolt: p('<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>'), pen: p('<path d="M4 20h4L19 9l-4-4L4 16z"/>'),
    arrow: p('<path d="M5 12h14M13 6l6 6-6 6"/>'), check: p('<path d="M5 12l5 5 9-10"/>'),
    play: p('<path d="M7 5l12 7-12 7z" fill="currentColor"/>'), stop: p('<rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor"/>'),
    flask: p('<path d="M9 3h6M10 3v6L4.5 18.5A2 2 0 0 0 6.2 21h11.6a2 2 0 0 0 1.7-2.5L14 9V3"/><path d="M7 15h10"/>'),
    edit: p('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>'),
    grid: p('<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>'),
    swap: p('<path d="M7 4l-4 4 4 4M3 8h14M17 20l4-4-4-4M21 16H7"/>'),
    bars: p('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'),
    gauge: p('<path d="M12 14l4-6"/><path d="M3.5 18a10 10 0 1 1 17 0"/>'),
    revert: p('<path d="M3 7v5h5"/><path d="M3.5 12A9 9 0 1 0 6 5.7L3 8"/>'),
    move: p('<path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/>'),
    brush: p('<path d="M9.5 14.5l-4 4.5c-.8.9-.2 2 1 2 2.3 0 4-1.5 4-3.5"/><path d="M9.5 14.5L19 5a1.4 1.4 0 0 1 2 2l-9.5 9.5"/><path d="M9.5 14.5l2 2"/>'),
    chevron: p('<path d="M8 10l4 4 4-4"/>'),
    dot: '<svg viewBox="0 0 8 8"><circle cx="4" cy="4" r="3.2" fill="currentColor"/></svg>'
  };
})();
