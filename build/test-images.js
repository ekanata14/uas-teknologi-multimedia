const path = require('path'), fs = require('fs');
const { launch, connect, evaluate, sleep } = require('./cdp.js');
const SITE = path.resolve(__dirname, '..', 'daluna-site');
(async () => {
  const pages = fs.readdirSync(SITE).filter(f => /^(DS|SC-).*\.html$/.test(f)).sort();
  const { proc, wsUrl } = await launch();
  const cdp = connect(wsUrl); await cdp.ready;
  await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1000, deviceScaleFactor: 1, mobile: false });
  let bad = 0, totalImgs = 0;
  for (const f of pages) {
    await cdp.send('Page.navigate', { url: 'file://' + path.join(SITE, f) });
    await sleep(900);
    const r = await evaluate(cdp, () => {
      // map tiles are fetched live and covered by build/test-maps.js
      const imgs = Array.from(document.images).filter(i => !i.classList.contains('leaflet-tile'));
      return { n: imgs.length, broken: imgs.filter(i => !i.complete || i.naturalWidth === 0).map(i => i.getAttribute('src')) };
    });
    totalImgs += r.n;
    if (r.broken.length) { bad++; console.log(f, 'GAGAL MUAT:', r.broken.slice(0, 3)); }
  }
  console.log(`\ngambar diperiksa: ${totalImgs} di ${pages.length} halaman | halaman bermasalah: ${bad}`);
  cdp.close(); proc.kill();
})();
