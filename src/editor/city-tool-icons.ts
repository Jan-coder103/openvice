/** Original, dependency-free 24px outline icons for the city tool bar.
 * The visible text remains the accessible button name. */
const geometry = {
  select: 'M5 3l14 10-7 1-3 7-4-18z M12 14l5 6',
  terrain: 'M2 19l7-12 5 8 3-5 5 9H2z M7 11l2 2 2-2',
  roads: 'M5 21C5 12 4 7 9 3M19 21c0-9 1-14-4-18M12 20v-3m0-4v-3m0-4V3',
  zones: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  objects: 'M12 2l9 5v10l-9 5-9-5V7z M3 7l9 5 9-5M12 12v10',
  demolish: 'M3 5h18M9 5V3h6v2M5 5l1 16h12l1-16M10 9v8m4-8v8',
  back: 'M10 5l-7 7 7 7M3 12h18',
  land: 'M2 19h20M3 15l4-5 5 5 4-4 5 4M12 2v8M8 6h8',
  water: 'M2 17c3 0 3-3 6-3s3 3 6 3 3-3 8-3M2 21c3 0 3-3 6-3s3 3 6 3 3-3 8-3M8 5h8',
  raise: 'M2 20l5-4 5 4 5-4 5 4M12 15V3m-5 5 5-5 5 5',
  lower: 'M2 20l5-4 5 4 5-4 5 4M12 2v12m-5-5 5 5 5-5',
  smooth: 'M2 16c3 0 4-6 7-6s3 6 6 6 5-3 7-3M2 20h20M3 5h18',
  level: 'M2 18h20M3 13h18M5 9V4m14 5V4M3 6h6m6 0h6M10 16l2 2 2-2',
  slope: 'M3 20h18V6L3 20zM7 17v3m5-7v7m5-11v11M4 13l8-6m-5 0 5 0v5',
  paint: 'M4 17l3-3 7 7H4v-4z M9 13l8-10 4 4-10 8M7 14l4 4M15 5l4 4',
  spawn: 'M6 22V3m0 1c5-3 7 4 13 1v10c-6 3-8-4-13-1M3 22h6',
  sample: 'M4 20l3-6 8-8 3 3-8 8-6 3zM14 5l2-2 5 5-2 2M5 21h14',
  house: 'M2 12l10-9 10 9M5 10v11h14V10M10 21v-7h4v7',
  minivan: 'M3 17V9l3-4h11l4 4v8H3zM5 17v2h3v-2m8 0v2h3v-2M6 10h12M12 5v5',
  pickup: 'M3 17V9l4-4h6v7h8v5H3zM5 17v2h3v-2m8 0v2h3v-2M7 6v5h6',
  chapel: 'M12 2v5M9 4h6M8 10l4-5 4 5v11H8zM3 21V13l5-3m8 0 5 3v8H3zM11 21v-5h2v5',
  palm: 'M11 22c1-6 3-10 1-15M12 7C9 1 4 3 2 7c4-2 7-1 10 0M12 7c1-6 6-6 10-2-5-1-8 0-10 2M12 7c5-2 9 1 9 6-3-4-6-5-9-6M12 7c-5-1-9 2-9 6 3-4 6-5 9-6',
  lamp: 'M9 22V6c0-2 2-3 4-3h5l3 3h-8M3 22h12M17 9l-2 3m6-3v3',
  rotate: 'M20 5v6h-6M20 11a8 8 0 1 0-1 6',
  cancel: 'M5 5l14 14M19 5L5 19',
  straight: 'M3 19L19 3M5 21L21 5M3 12v7h7',
  curve: 'M3 21C3 8 8 3 21 3M6 21C6 10 10 6 21 6',
  freehand: 'M3 20c1-8 9 2 10-7S19 4 21 3M3 16v4h4',
  grid: 'M3 3h18v18H3z M9 3v18M15 3v18M3 9h18M3 15h18',
  reshape: 'M3 19C3 8 8 3 21 3M3 17h4v4H3z M9 7h4v4H9z M17 3h4v4h-4z',
  roundabout: 'M18 5a8 8 0 0 0-13 9M6 19a8 8 0 0 0 13-9M18 2v5h-5M6 22v-5h5',
  upgrade: 'M6 21V3M18 21V3M9 10l3-4 3 4m-3-4v12',
  reverse: 'M4 7h15l-4-4M19 7l-4 4M20 17H5l4-4M5 17l4 4',
  oneway: 'M5 21V3m14 18V3M12 18V6m-4 4 4-4 4 4',
  avenue: 'M2 21V3m20 18V3M7 21V3m10 18V3M12 21v-4m0-4V9m0-4V3',
  gravel: 'M3 21l3-18m15 18L18 3M9 7h1m4 4h1m-6 5h1m4 4h1',
  path: 'M12 3a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM11 8l-3 5-4 1m7-6 5 4 3-1M11 8l1 7 4 6m-4-6-4 6',
  bridge: 'M2 8h20M2 12h20M5 12v8m14-8v8M5 12c0 5 14 5 14 0M2 21h20',
  snap: 'M5 3h14M3 5v14m18-14v14M5 21h14M12 7v10M7 12h10',
  confirm: 'M4 12l5 5 11-11',
  sign: 'M12 21V3M5 5h14l3 4-3 4H5z',
  residential: 'M2 12l6-6 6 6M4 11v9h8v-9M14 8l4-4 4 4M16 8v12h5V8M7 20v-5h3v5',
  commercial: 'M3 9h18l-2-5H5zM4 9v12h16V9M7 21v-7h5v7M15 13h3v4h-3',
  industrial: 'M3 21V10l6 4v-4l6 4V3h4l2 18H3z M6 18h2m3 0h2m3 0h2',
  office: 'M5 21V3h14v18H5zM9 7h1m4 0h1m-6 4h1m4 0h1m-6 4h1m4 0h1M11 21v-3h2v3',
  marquee: 'M3 8V3h5m8 0h5v5m0 8v5h-5m-8 0H3v-5M8 8h8v8H8z',
  fill: 'M7 3l12 12-6 6L1 9zM3 11h14m4 4c-4 5-2 7 0 7s4-2 0-7',
  pin: 'M8 3h8l-1 6 4 4H5l4-4zM12 13v9',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6',
  signal: 'M9 21V3h8v13h-8M12 6h2m-2 4h2m-2 4h2M4 21h12',

} satisfies Record<string,string>;
export type CityToolIcon=keyof typeof geometry;
export function cityToolIcon(icon:CityToolIcon):SVGSVGElement{
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
  svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');
  svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.65');
  svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');path.setAttribute('d',geometry[icon]);svg.append(path);
  return svg;
}
