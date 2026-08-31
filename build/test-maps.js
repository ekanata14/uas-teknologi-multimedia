// Maps must be real Leaflet maps drawing local OSM tiles, and SC-19 must price
// the pickup from the same coordinates the map shows.
const path = require('path');
const { launch, connect, evaluate, sleep } = require('./cdp.js');
const SITE = path.resolve(__dirname, '..', 'daluna-site');
const url = f => 'file://' + path.join(SITE, f);
const SCREENS = [
  ['SC-19.html', { vectors: 1, markers: 2 }],   // radius circle + pins
  ['SC-06.html', { vectors: 1, markers: 2 }],   // itinerary route
  ['SC-11.html', { vectors: 1, markers: 3 }],   // live trip route + vehicle
  ['SC-30.html', { vectors: 1, markers: 2 }],   // geofence circle
  ['SC-32.html', { vectors: 1, markers: 3 }],   // driver navigation
  ['SC-37.html', { vectors: 0, markers: 4 }],   // monitored trips
];
const probe = () => {
  const el = document.querySelector('.leaflet-container');
  const tiles = Array.from(document.querySelectorAll('img.leaflet-tile'));
  return {
    live: !!(el && el._dcMap),
    onlineTiles: tiles.every(t => /^https:\/\//.test(t.getAttribute('src') || '')),
    host: (tiles[0] && (tiles[0].getAttribute('src') || '').split('/')[2]) || '-',
    tiles: tiles.length,
    broken: tiles.filter(t => !t.complete || t.naturalWidth === 0).length,
    markers: document.querySelectorAll('.leaflet-marker-icon').length,
    vectors: document.querySelectorAll('.leaflet-overlay-pane path').length,
    fakeLeft: document.querySelectorAll('[style*="radial-gradient(circle at"]:not([data-dc-map])').length,
    attribution: !!document.querySelector('.leaflet-control-attribution'),
  };
};
(async () => {
  const { proc, wsUrl } = await launch();
  const cdp = connect(wsUrl); await cdp.ready;
  await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 1000, deviceScaleFactor: 1, mobile: false });
  const errs = [];
  cdp.on('Runtime.exceptionThrown', p => errs.push(String(p.exceptionDetails.text)));
  let pass = 0, fail = 0;
  const check = (n, ok, d) => { ok ? pass++ : fail++; console.log(`${ok ? 'PASS ' : 'GAGAL'} ${n}${d ? ' :: ' + d : ''}`); };

  for (const [f, want] of SCREENS) {
    await cdp.send('Page.navigate', { url: url(f) });
    await sleep(4000);   // live tiles need a moment to arrive
    const r = await evaluate(cdp, probe);
    check(`${f} peta Leaflet + ubin online`,
      r.live && r.tiles >= 4 && r.broken === 0 && r.onlineTiles && r.fakeLeft === 0 && r.attribution,
      `${r.tiles} ubin dari ${r.host} (${r.broken} gagal), tekstur tersisa=${r.fakeLeft}`);
    check(`${f} lapisan sesuai`, r.markers >= want.markers && r.vectors >= want.vectors,
      `marker=${r.markers} (≥${want.markers}), garis=${r.vectors} (≥${want.vectors})`);
  }

  // SC-19: the surcharge must match the real distance beyond the 15 km radius
  await cdp.send('Page.navigate', { url: url('SC-19.html') }); await sleep(2500);
  const res = await evaluate(cdp, () => {
    const art = document.querySelector('.dc-artboard');
    const pick = Array.from(art.querySelectorAll('*'))
      .find(e => e.textContent.trim().startsWith('Canggu') && getComputedStyle(e).cursor === 'pointer');
    pick.click();
    return new Promise(r => setTimeout(() => {
      const check = Array.from(art.querySelectorAll('*'))
        .find(e => e.textContent.trim() === 'Cek Jangkauan' && getComputedStyle(e).cursor === 'pointer');
      check.click();
      setTimeout(() => {
        const M = window.DalunaMaps;
        const d = M.haversine(M.P.ubudPalace, M.P.canggu);
        const row = Array.from(art.querySelectorAll('div'))
          .filter(x => x.textContent.includes('Surcharge Jarak')).pop();
        const total = Array.from(art.querySelectorAll('div'))
          .filter(x => x.children.length === 2 && x.textContent.trim().startsWith('Total')).pop();
        r({
          km: window.__dalunaApp.state.extraKm,
          realKm: Math.round(d * 10) / 10,
          row: row ? row.textContent.replace(/\s+/g, ' ').trim().slice(0, 80) : null,
          total: total ? total.textContent.replace(/\s+/g, ' ').trim() : null,
        });
      }, 500);
    }, 500));
  });
  const expectedTotal = 'Rp ' + (450000 + res.km * 7500).toLocaleString('id-ID');
  check('SC-19 jarak dari koordinat nyata', Math.abs(res.realKm - 15 - res.km) <= 1.5,
    `jarak asli ${res.realKm} km, dipakai ${res.km} km di luar radius`);
  check('SC-19 total = harga dasar + km × 7.500', (res.total || '').includes(expectedTotal),
    `${res.total} (harap ${expectedTotal})`);

  if (errs.length) console.log('\nEXCEPTIONS:', errs.slice(0, 3));
  console.log(`\n${pass} lulus, ${fail} gagal`);
  cdp.close(); proc.kill();
})();
