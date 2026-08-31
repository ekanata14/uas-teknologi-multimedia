// Turns build/tmp/raw/*.html snapshots into the static site in daluna-site/
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const RAW = path.join(__dirname, 'tmp', 'raw');
const SITE = path.join(ROOT, 'daluna-site');

const index = JSON.parse(fs.readFileSync(path.join(RAW, '_index.json'), 'utf8'));

// ---- fonts: reuse the @font-face block from the original template
const app = fs.readFileSync(path.join(__dirname, 'tmp', 'app.html'), 'utf8');
const fontCss = app
  .slice(app.indexOf('<style>') + 7, app.indexOf('</style>'))
  .split('../../daluna-site/assets/fonts/').join('assets/fonts/');

const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const fixPaths = h => h.split('../../daluna-site/assets/').join('assets/');

// Responsive downscale of the fixed 1440px artboard, CSS only.
let zoomSteps = '';
for (let w = 2560; w >= 520; w -= 60) {
  zoomSteps += `@media (max-width:${w}px){.stage{--zf:${((w - 60) / 1440).toFixed(3)}}}\n`;
}

const SHELL_CSS = `${fontCss}
*{box-sizing:border-box}
html,body{margin:0;padding:0;width:100%;overflow-x:hidden}
body{font-family:'Inter',system-ui,sans-serif;color:#2B2B2B;background:var(--page-bg,#F7F4EF)}
.wrap{width:100%}
.stage{width:1440px;zoom:var(--z,var(--zf,1));background:var(--page-bg,#F7F4EF)}
.stage a{color:inherit;text-decoration:none}
.sitemap{position:fixed;right:16px;bottom:16px;z-index:50;width:40px;height:40px;border-radius:50%;
  display:flex;align-items:center;justify-content:center;background:rgba(31,78,95,.82);color:#FFF;
  font-size:17px;text-decoration:none;box-shadow:0 4px 14px rgba(0,0,0,.22)}
.sitemap:hover{background:#1F4E5F}
${zoomSteps}`;

// The artboard has a fixed 1440px design width; this keeps it edge-to-edge at
// any viewport size (the media queries above are the no-JS fallback).
const FIT_SCRIPT = `<script>
(function(){
  var r=document.documentElement;
  function fit(){r.style.setProperty('--z', (window.innerWidth/1440).toFixed(5));}
  fit(); addEventListener('resize', fit, {passive:true});
})();
<\/script>`;

const page = ({ title, css, body }) => `<!DOCTYPE html>
<html lang="id"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<style>
${css}
</style>
</head>
<body>
${body}
</body></html>
`;

// ---- ordering: base screens in role order; a variant sits right after its base
const bases = index.filter(e => !e.variantOf);
const variantsOf = f => index.filter(e => e.variantOf === f);
const order = [];
for (const b of bases) { order.push(b); for (const v of variantsOf(b.file)) order.push(v); }

for (const e of order) {
  const heading = `${e.code} · ${e.name}${e.label ? ' — ' + e.label : ''}`;
  const raw = fixPaths(fs.readFileSync(path.join(RAW, e.file), 'utf8'));
  // Match the page gutter/letterbox colour to the artboard's own background.
  const bg = (raw.slice(0, 400).match(/background:\s*(#[0-9a-fA-F]{3,8}|rgb\([^)]+\))/) || [, '#F7F4EF'])[1];
  const body = `<div class="wrap"><div class="stage">
${raw}
</div></div>
<a class="sitemap" href="index.html" title="Daftar semua layar">&#9776;</a>
${FIT_SCRIPT}`;
  fs.writeFileSync(path.join(SITE, e.file), page({
    title: `DALUNA · ${heading}`, css: SHELL_CSS + `\n:root{--page-bg:${bg}}`, body,
  }));
}

// ---- index.html
const roles = [...new Map(bases.map(b => [b.role, b.roleLabel])).entries()];
const INDEX_CSS = `${fontCss}
*{box-sizing:border-box}
body{margin:0;background:#EDE9E1;font-family:'Inter',system-ui,sans-serif;color:#2B2B2B}
header{background:#1F4E5F;color:#FFF;padding:48px 32px 40px;text-align:center}
header h1{font-family:'Poppins',sans-serif;font-size:40px;letter-spacing:.08em;margin:0}
header p{font-family:'Playfair Display',serif;font-style:italic;color:#F2A65A;margin:10px 0 0;font-size:18px}
header small{display:block;margin-top:14px;color:#CFE0E4;font-size:13px}
main{max-width:1120px;margin:0 auto;padding:32px 20px 64px}
section{margin-bottom:36px}
h2{font-family:'Poppins',sans-serif;font-size:13px;letter-spacing:.14em;color:#1F4E5F;margin:0 0 14px;
  border-bottom:1px solid #E3DED6;padding-bottom:10px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:12px}
.card{display:block;background:#FFF;border:1px solid #E3DED6;border-radius:12px;padding:14px 16px;text-decoration:none;color:inherit}
.card:hover{border-color:#1F4E5F;box-shadow:0 6px 18px rgba(31,78,95,.10)}
.card b{display:block;font-size:11px;font-weight:700;color:#F2A65A;letter-spacing:.06em}
.card span{display:block;font-size:14px;margin-top:3px}
.card em{display:block;font-style:normal;font-size:11px;color:#7A7268;margin-top:6px}
footer{text-align:center;color:#7A7268;font-size:12px;padding:0 20px 40px}`;

const sections = roles.map(([key, label]) => `<section>
  <h2>${esc(label)} — ${bases.filter(b => b.role === key).length} layar</h2>
  <div class="grid">
${bases.filter(b => b.role === key).map(b => {
  const vs = variantsOf(b.file);
  return `    <a class="card" href="${b.file}"><b>${esc(b.code)}</b><span>${esc(b.name)}</span>${
    vs.length ? `<em>+ ${vs.length} varian: ${esc(vs.map(v => v.label).join(', '))}</em>` : ''}</a>`;
}).join('\n')}
  </div>
</section>`).join('\n');

fs.writeFileSync(path.join(SITE, 'index.html'), page({
  title: 'DALUNA — Prototipe Hi-Fi (Situs Statis)',
  css: INDEX_CSS,
  body: `<header>
  <h1>DALUNA</h1>
  <p>Every trip, under your moon.</p>
  <small>Prototipe Hi-Fi · ${bases.length} layar · ${index.length - bases.length} varian · ${roles.length} peran · statis, tanpa server</small>
</header>
<main>
${sections}
</main>
<footer>Diekspor dari “HIGH FIDELITY_DALUNA Prototipe v1 (Standalone)”. Halaman bersifat statis: tab, modal, dan slider ditampilkan pada state tetap.</footer>`,
}));

console.log(`halaman: ${order.length} + index.html`);
