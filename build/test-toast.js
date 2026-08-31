const path = require('path'), fs = require('fs');
const { launch, connect, evaluate, sleep } = require('./cdp.js');
const SITE = path.resolve(__dirname, '..', 'daluna-site');
const clickText = t => {
  const norm = s => s.replace(/\s+/g, ' ').trim();
  const st = document.querySelector('div[style*="1440px"]');
  const el = Array.from(st.querySelectorAll('*')).reverse()
    .find(e => norm(e.textContent) === t && getComputedStyle(e).cursor === 'pointer');
  if (!el) return 'no-control';
  el.click();
  return 'clicked';
};
const probeToast = () => {
  const st = document.querySelector('div[style*="1440px"]');
  const outside = Array.from(document.querySelectorAll('#dc-root *'))
    .filter(e => !st.contains(e) && e.children.length === 0 && e.textContent.trim());
  return outside.map(e => {
    const r = e.getBoundingClientRect();
    return { t: e.textContent.trim().slice(0, 60), x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), vis: r.width > 0 && r.y < innerHeight && r.y + r.height > 0 };
  });
};
(async () => {
  const { proc, wsUrl } = await launch();
  const cdp = connect(wsUrl); await cdp.ready;
  await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 1000, deviceScaleFactor: 1, mobile: false });
  for (const [f, btn] of [['SC-29.html', 'Simpan Harga Net'], ['SC-34.html', 'Setujui'], ['SC-03.html', 'Masuk'], ['SC-16.html', 'Cairkan Dana']]) {
    await cdp.send('Page.navigate', { url: 'file://' + path.join(SITE, f) });
    await sleep(1100);
    console.log(f, btn, await evaluate(cdp, clickText, btn));
    await sleep(300);
    console.log('   toast?', JSON.stringify(await evaluate(cdp, probeToast)));
    if (f === 'SC-29.html') {
      const shot = await cdp.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: 1600, height: 1000, scale: 0.5 } });
      fs.writeFileSync(path.join(__dirname, 'tmp', 'shots', 'toast.png'), Buffer.from(shot.data, 'base64'));
    }
  }
  cdp.close(); proc.kill();
})();
