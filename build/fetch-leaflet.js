// Vendors Leaflet into the site so the maps work without a CDN.
const fs = require('fs'), path = require('path');
const OUT = path.resolve(__dirname, '..', 'daluna-site', 'app', 'leaflet');
const BASE = 'https://unpkg.com/leaflet@1.9.4/dist/';
const FILES = ['leaflet.js', 'leaflet.css',
  'images/marker-icon.png', 'images/marker-icon-2x.png', 'images/marker-shadow.png'];

(async () => {
  for (const f of FILES) {
    const dest = path.join(OUT, f);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    if (fs.existsSync(dest)) { console.log('ada   ', f); continue; }
    const r = await fetch(BASE + f);
    if (!r.ok) throw new Error(f + ' -> HTTP ' + r.status);
    fs.writeFileSync(dest, Buffer.from(await r.arrayBuffer()));
    console.log('unduh ', f, fs.statSync(dest).size, 'byte');
  }
})();
