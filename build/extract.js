const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'HIGH FIDELITY_DALUNA Prototipe v1 (Standalone) (1) (1).html');
const SITE = path.join(ROOT, 'daluna-site');
const TMP = path.join(__dirname, 'tmp');

const lines = fs.readFileSync(SRC, 'utf8').split('\n');
function tagPayload(type) {
  const i = lines.findIndex(l => l.includes(`<script type="__bundler/${type}">`));
  if (i < 0) throw new Error('missing ' + type);
  return JSON.parse(lines[i + 1]);
}
const manifest = tagPayload('manifest');
const template = tagPayload('template');
const extRes = tagPayload('ext_resources');

fs.rmSync(TMP, { recursive: true, force: true });
for (const d of ['fonts', 'img'].map(x => path.join(SITE, 'assets', x))) fs.mkdirSync(d, { recursive: true });
fs.mkdirSync(TMP, { recursive: true });

const zlib = require('zlib');
function bytes(entry) {
  const b = Buffer.from(entry.data, 'base64');
  return entry.compressed ? zlib.gunzipSync(b) : b;
}

// uuid -> relative path (as referenced from build/tmp/app.html, which sits next
// to the scripts but must reach daluna-site/assets for fonts and images)
const rel = {};
const imgIdByUuid = {};
for (const r of extRes) imgIdByUuid[r.uuid] = r.id; // e.g. img_terrace

const resources = {}; // window.__resources for imgFor()
for (const [uuid, entry] of Object.entries(manifest)) {
  const buf = bytes(entry);
  if (entry.mime === 'font/woff2') {
    fs.writeFileSync(path.join(SITE, 'assets/fonts', uuid + '.woff2'), buf);
    rel[uuid] = '../../daluna-site/assets/fonts/' + uuid + '.woff2';
  } else if (entry.mime === 'image/jpeg') {
    const id = imgIdByUuid[uuid] || ('img_' + uuid.slice(0, 8));
    const name = id.replace(/^img_/, '') + '.jpg';
    fs.writeFileSync(path.join(SITE, 'assets/img', name), buf);
    rel[uuid] = '../../daluna-site/assets/img/' + name;
    resources[id] = '../../daluna-site/assets/img/' + name;
  } else {
    fs.writeFileSync(path.join(TMP, uuid + '.js'), buf);
    rel[uuid] = uuid + '.js';
  }
}

let html = template;
for (const [uuid, p] of Object.entries(rel)) html = html.split(uuid).join(p);
const leftover = html.match(/(?<![/\w-])[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?![.\w-])/g);
if (leftover) console.warn('WARN unresolved uuids:', [...new Set(leftover)].slice(0, 5));

// React/ReactDOM ship in the manifest but the template does not tag them;
// dc-runtime needs window.React before it runs.
const REACT = 'd15ea5c1-8d5a-40ae-ae52-95d9590b23b4.js';
const REACT_DOM = '6a50cc57-e219-49f0-8fbb-3dc147af76f2.js';
html = html.replace('<script src="d3a0378a-9615-45f5-bd14-9f3911294d7b.js"></script>',
  `<script src="${REACT}"></script>\n<script src="${REACT_DOM}"></script>\n<script src="d3a0378a-9615-45f5-bd14-9f3911294d7b.js"></script>`);
html = html.replace('</head>', `<script>window.__resources=${JSON.stringify(resources)};</script>\n</head>`);
fs.writeFileSync(path.join(TMP, 'app.html'), html);

console.log('assets:', Object.keys(manifest).length, '| images:', Object.keys(resources).length, '| app.html', html.length, 'bytes');
