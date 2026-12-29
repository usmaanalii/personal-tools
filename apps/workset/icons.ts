const paths = {
  trash: '<path d="M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/>',
  drop: '<path d="M5 4v9a3 3 0 0 0 3 3h11m-5-5 5 5-5 5"/>',
  copy: '<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M15 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h3"/>',
  chart: '<path d="M4 3v17h17M9 15v-5m5 5V5m5 10V8"/>',
  repeat:
    '<path d="m16 3 4 4-4 4M4 11V9a2 2 0 0 1 2-2h14M8 21l-4-4 4-4m12 0v2a2 2 0 0 1-2 2H4"/>',
  overview:
    '<rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/>',
  history:
    '<path d="M3 12a9 9 0 1 1 9 9 9 9 0 0 1-6.7-3M3 12V5m0 7h7m2-5v5l3 2"/>',
  library: '<path d="M4 5h3v14H4zm6 0h3v14h-3zm6.5.5 3-.7 3.2 13.5-3 .7z"/>',
  notes:
    '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6m-6 4h6m-6 4h3"/>',
  data: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v7c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12v7c0 1.7 3.6 3 8 3s8-1.3 8-3v-7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  arrow: '<path d="m10 6 6 6-6 6"/>',
  forward: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
  workout:
    '<path d="M6.5 6v12m11-12v12M3 9v6m18-6v6M6.5 12h11M3 12h3.5m11 0H21"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5"/>',
  calendar:
    '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
  upload: '<path d="M12 16V3m-5 5 5-5 5 5M4 16v4h16v-4"/>',
  download: '<path d="M12 3v13m-5-5 5 5 5-5M4 17v4h16v-4"/>',
  mark: '<g transform="rotate(-32 12 12)" stroke-width="2.5"><path d="M1 12h22M3 9v6m3-9v12M18 6v12m3-9v6"/></g>',
}

export function icon(name: keyof typeof paths, size = 20) {
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">${paths[name] ?? ''}</svg>`
}
