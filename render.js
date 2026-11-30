#!/usr/bin/env node
// Renders every charts/*.json 2x2 into a 1080x1350 PNG in out/.
// Usage: node render.js [chart-id ...] [--theme=name] [--out=dir] [--suffix=name]
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const HANDLE = process.env.HANDLE || '@yourhandle';
const DEFAULT_THEME = 'poster';
const W = 1080, H = 1350;
const PLOT = { left: 50, top: 236, size: 980 };

const face = (family, file, extra = '') => {
  const b64 = fs.readFileSync(path.join(__dirname, 'fonts', file)).toString('base64');
  return `@font-face{font-family:'${family}';src:url(data:font/woff2;base64,${b64}) format('woff2');font-weight:100 900;${extra}}`;
};
// Condensed all-caps display face for the title and axis labels; place names stay in Inter.
const condensed = (family, files, o) => ({
  titleMax: o.max,
  faces: () => files.map((f) => face(family, f, o.stretch ? `font-stretch:${o.stretch};` : '')).join(''),
  css: `:root{--display:'${family}',sans-serif;--text:'Inter',sans-serif;}
    h1{text-transform:uppercase;letter-spacing:-.005em;line-height:.9;${o.h1 || ''}}
    .pill,.handle{font-size:29px;letter-spacing:.05em;${o.pill || ''}}
    .bullet{font-family:'Inter Display','Inter',sans-serif;}`,
});
// A theme sets the typefaces. --display is used for the title and axis labels, --text for everything else.
const THEMES = {
  inter: { faces: () => '', css: `:root{--display:'Inter Display','Inter',sans-serif;--text:'Inter',sans-serif;}` },
  poster: condensed('Archivo', ['archivo-latin-standard-normal.woff2'], { stretch: '62% 125%', h1: 'font-stretch:62%;font-weight:900;', pill: 'font-stretch:75%;font-weight:800;', max: 118 }),
  'league-gothic': condensed('League Gothic', ['league-gothic-latin-400-normal.woff2'], { h1: 'letter-spacing:.005em;', pill: 'font-size:34px;letter-spacing:.06em;padding:6px 15px 7px;', max: 140 }),
  anybody: condensed('Anybody', ['anybody-latin-standard-normal.woff2'], { stretch: '50% 150%', h1: 'font-stretch:62%;font-weight:900;', pill: 'font-stretch:75%;font-weight:800;font-size:27px;', max: 118 }),
  barlow: condensed('Barlow Condensed', ['barlow-condensed-latin-900-normal.woff2'], { h1: 'letter-spacing:0;', pill: 'font-size:31px;padding:7px 15px 8px;', max: 122 }),
  protest: condensed('Protest Strike', ['protest-strike-latin-400-normal.woff2'], { h1: 'letter-spacing:.005em;', pill: 'font-size:28px;', max: 112 }),
  anton: condensed('Anton', ['anton-latin-400-normal.woff2'], { h1: 'letter-spacing:.005em;', pill: 'font-size:27px;letter-spacing:.06em;', max: 112 }),
  editorial: {
    titleMax: 88,
    faces: () => face('Fraunces', 'fraunces-latin-full-normal.woff2') + face('Fraunces', 'fraunces-latin-full-italic.woff2', 'font-style:italic;'),
    css: `:root{--display:'Fraunces',serif;--text:'Inter',sans-serif;}
      h1{font-weight:800;font-variation-settings:'opsz' 144,'SOFT' 0,'WONK' 1;letter-spacing:-.03em;}
      .sub{font-family:'Fraunces',serif;font-style:italic;font-weight:400;font-size:26px;font-variation-settings:'opsz' 30;}
      .bullet{font-family:'Inter Display','Inter',sans-serif;}
      .generic .name{font-family:'Fraunces',serif;font-weight:500;font-size:27px;font-variation-settings:'opsz' 30;}`,
  },
};

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// "NYC Pizza Map" -> the subject ("Pizza") takes the chart's accent colour.
const title = (t) => {
  const m = /^(NYC )(.+)( Map)$/.exec(t);
  return m ? `${esc(m[1])}<em>${esc(m[2])}</em>${esc(m[3])}` : esc(t);
};

function html(chart, theme) {
  const items = chart.items.map((it, i) => {
    const inner = it.bullet
      ? `<span class="bullet" style="background:${it.bullet.bg};color:${it.bullet.fg || '#fff'}">${esc(it.label)}</span>` +
        (it.note ? `<span class="note">${esc(it.note)}</span>` : '')
      : `<span class="name">${esc(it.label)}</span>`;
    return `<div class="item${it.generic ? ' generic' : ''}" data-i="${i}" data-x="${it.x}" data-y="${it.y}">${inner}</div>`;
  }).join('\n');
  const c = chart.corners || {};
  const hl = chart.highlight ? `<div class="hl hl-${chart.highlight}"></div>` : '';
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  :root { --paper:#F3EFE4; --ink:#141414; --accent:${chart.accent}; --tint:${chart.tint || chart.accent}; }
  * { box-sizing:border-box; margin:0; padding:0; }
  body { width:${W}px; height:${H}px; background:var(--paper); color:var(--ink);
         font-family:var(--text); position:relative; overflow:hidden; -webkit-font-smoothing:antialiased; }
  header { position:absolute; inset:0 0 auto 0; height:196px; background:var(--ink); color:#fff; padding:19px 50px 0; display:flex; flex-direction:column; justify-content:center; gap:8px; }
  header::before { content:''; position:absolute; left:0; right:0; top:16px; height:3px; background:#fff; }
  h1 { align-self:flex-start; margin:0 0 0 -3px; font-family:var(--display); font-weight:800; font-size:${theme.titleMax || 80}px; letter-spacing:-.025em; line-height:.95; white-space:nowrap; }
  .sub { font-size:23px; line-height:1; font-weight:500; color:#B9B6AE; white-space:nowrap; }
  h1 em { font-style:normal; color:var(--accent); }
  #plot { position:absolute; left:${PLOT.left}px; top:${PLOT.top}px; width:${PLOT.size}px; height:${PLOT.size}px; }
  .hl { position:absolute; width:50%; height:50%; background:var(--tint); opacity:.13; }
  .hl-tl { left:0; top:0; } .hl-tr { right:0; top:0; } .hl-bl { left:0; bottom:0; } .hl-br { right:0; bottom:0; }
  .ax { position:absolute; background:var(--ink); }
  .ax.h { left:0; right:0; top:50%; height:3px; margin-top:-1.5px; }
  .ax.v { top:0; bottom:0; left:50%; width:3px; margin-left:-1.5px; }
  .pill { position:absolute; background:var(--ink); color:#fff; font-family:var(--display); font-weight:800;
          font-size:25px; letter-spacing:.07em; padding:9px 16px 8px; white-space:nowrap; line-height:1; border-radius:4px; }
  .pill.t { left:50%; top:0; transform:translateX(-50%); }
  .pill.b { left:50%; bottom:0; transform:translateX(-50%); }
  .pill.l { left:0; top:50%; transform:translateY(-50%); }
  .pill.r { right:0; top:50%; transform:translateY(-50%); }
  .corner { position:absolute; font-size:17px; font-weight:800; letter-spacing:.15em; color:var(--ink); opacity:.42; white-space:nowrap; line-height:1; }
  .corner.tl { left:4px; top:8px; } .corner.tr { right:4px; top:8px; }
  .corner.bl { left:4px; bottom:8px; } .corner.br { right:4px; bottom:8px; }
  .item { position:absolute; transform:translate(-50%,-50%); text-align:center; white-space:pre; display:flex; flex-direction:column; align-items:center; gap:5px; }
  .name { font-size:${chart.itemSize || 25}px; font-weight:700; line-height:1.08; letter-spacing:-.012em; }
  .generic .name { font-style:italic; font-weight:600; }
  .bullet { width:74px; height:74px; border-radius:50%; display:flex; align-items:center; justify-content:center;
            font-family:var(--display); font-weight:800; font-size:44px; line-height:1; }
  .note { font-size:19px; font-weight:600; line-height:1.1; color:#4A4842; white-space:pre; }
  footer { position:absolute; left:50px; right:50px; bottom:0; height:${H - PLOT.top - PLOT.size}px; display:flex; align-items:center; justify-content:space-between; }
  .cta { font-size:25px; font-weight:600; }
  .cta b { font-weight:800; }
  .handle { font-family:var(--display); font-size:25px; font-weight:800; background:var(--ink); color:#fff; padding:9px 16px; border-radius:4px; }
  ${theme.faces()}
  ${theme.css}
  </style></head><body>
  <header>
    <h1>${title(chart.title)}</h1>
    <div class="sub">${esc(chart.subtitle || '')}</div>
  </header>
  <div id="plot">
    ${hl}
    <div class="ax h"></div><div class="ax v"></div>
    <div class="corner tl">${esc(c.tl || '')}</div><div class="corner tr">${esc(c.tr || '')}</div>
    <div class="corner bl">${esc(c.bl || '')}</div><div class="corner br">${esc(c.br || '')}</div>
    ${items}
    <div class="pill t">${esc(chart.axes.top)}</div><div class="pill b">${esc(chart.axes.bottom)}</div>
    <div class="pill l">${esc(chart.axes.left)}</div><div class="pill r">${esc(chart.axes.right)}</div>
  </div>
  <footer><div class="cta">${chart.cta || '<b>Wrong?</b> Fight us in the comments.'}</div><div class="handle">${esc(HANDLE)}</div></footer>
  </body></html>`;
}

// Runs in the page: place items from data coords, then nudge apart until nothing overlaps.
function layout(size) {
  const GAP = 9, AXIS = 12, EDGE = 8, half = size / 2;
  const h1 = document.querySelector('h1');
  for (let fs = parseFloat(getComputedStyle(h1).fontSize); h1.offsetWidth > size && fs > 40; fs -= 1) h1.style.fontSize = fs + 'px';
  const plot = document.getElementById('plot').getBoundingClientRect();
  const fixed = [...document.querySelectorAll('.pill, .corner')].filter((e) => e.textContent).map((e) => {
    const r = e.getBoundingClientRect();
    return { cx: r.left - plot.left + r.width / 2, cy: r.top - plot.top + r.height / 2, w: r.width, h: r.height, fixed: true, label: e.textContent };
  });
  const els = [...document.querySelectorAll('.item')];
  const nodes = els.map((e) => {
    const x = +e.dataset.x, y = +e.dataset.y;
    const r = e.getBoundingClientRect();
    const n = { el: e, w: r.width, h: r.height, cx: half + (x / 100) * half, cy: half - (y / 100) * half, label: e.textContent };
    n.ox = n.cx; n.oy = n.cy;
    // each item stays inside its own quadrant
    n.minX = x < 0 ? EDGE + n.w / 2 : half + AXIS + n.w / 2;
    n.maxX = x < 0 ? half - AXIS - n.w / 2 : size - EDGE - n.w / 2;
    n.minY = y > 0 ? EDGE + n.h / 2 : half + AXIS + n.h / 2;
    n.maxY = y > 0 ? half - AXIS - n.h / 2 : size - EDGE - n.h / 2;
    return n;
  });
  const clamp = (n) => { n.cx = Math.min(n.maxX, Math.max(n.minX, n.cx)); n.cy = Math.min(n.maxY, Math.max(n.minY, n.cy)); };
  const pen = (a, b) => ({ dx: (a.w + b.w) / 2 + GAP - Math.abs(a.cx - b.cx), dy: (a.h + b.h) / 2 + GAP - Math.abs(a.cy - b.cy) });
  nodes.forEach(clamp);
  const all = nodes.concat(fixed);
  for (let iter = 0; iter < 600; iter++) {
    let moved = false;
    for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < all.length; j++) {
      const a = nodes[i], b = all[j];
      const { dx, dy } = pen(a, b);
      if (dx <= 0 || dy <= 0) continue;
      moved = true;
      const share = b.fixed ? 1 : 0.5;
      // push along the cheaper axis, relative to label shape
      if (dx < dy) { const s = a.cx < b.cx ? -1 : 1; a.cx += s * dx * share; if (!b.fixed) b.cx -= s * dx * share; }
      else { const s = a.cy < b.cy ? -1 : 1; a.cy += s * dy * share; if (!b.fixed) b.cy -= s * dy * share; }
      clamp(a); if (!b.fixed) clamp(b);
    }
    if (!moved) break;
  }
  const report = { overlaps: [], moved: [] };
  for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < all.length; j++) {
    const { dx, dy } = pen(nodes[i], all[j]);
    if (dx > GAP + 1 && dy > GAP + 1) report.overlaps.push(`${nodes[i].label.replace(/\n/g, ' ')} × ${all[j].label.replace(/\n/g, ' ')}`);
  }
  nodes.forEach((n) => {
    n.el.style.left = n.cx + 'px'; n.el.style.top = n.cy + 'px';
    const d = Math.hypot(n.cx - n.ox, n.cy - n.oy);
    if (d > 45) report.moved.push(`${n.label.replace(/\n/g, ' ')} (${Math.round(d)}px)`);
  });
  return report;
}

(async () => {
  const dir = path.join(__dirname, 'charts');
  const args = process.argv.slice(2);
  const opt = (k, d) => (args.find((a) => a.startsWith(`--${k}=`)) || `--${k}=${d}`).split('=')[1];
  const themeName = opt('theme', DEFAULT_THEME), outDir = path.resolve(__dirname, opt('out', 'out'));
  const theme = THEMES[themeName];
  if (!theme) throw new Error(`Unknown theme "${themeName}". Options: ${Object.keys(THEMES).join(', ')}`);
  fs.mkdirSync(outDir, { recursive: true });
  const want = args.filter((a) => !a.startsWith('--'));
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort()
    .filter((f) => !want.length || want.includes(path.basename(f, '.json')));
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  let bad = 0;
  for (const f of files) {
    const chart = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    await page.setContent(html(chart, theme));
    await page.evaluate(() => document.fonts.ready);
    const report = await page.evaluate(layout, PLOT.size);
    const out = path.join(outDir, path.basename(f, '.json') + (opt('suffix', '') ? '-' + opt('suffix', '') : '') + '.png');
    await page.screenshot({ path: out });
    console.log(`${out}  (${chart.items.length} items)`);
    if (report.overlaps.length) { bad++; console.log('  OVERLAPS:\n   ' + report.overlaps.join('\n   ')); }
    if (report.moved.length) console.log('  nudged far: ' + report.moved.join('; '));
  }
  await browser.close();
  process.exit(bad ? 1 : 0);
})();
