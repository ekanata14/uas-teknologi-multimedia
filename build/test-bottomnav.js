// Clicks every bottom-nav item on a phone viewport and checks where it lands.
const path = require('path'), fs = require('fs');
const { launch, connect, evaluate, sleep } = require('./cdp.js');
const SITE = path.resolve(__dirname, '..', 'daluna-site');
const clickNth = n => {
  const nav = document.querySelector('.dc-bottomnav');
  const a = nav.querySelectorAll('a')[n];
  if (!a) return 'MISSING';
  const r = a.getBoundingClientRect();
  if (r.width < 40 || r.height < 30) return 'TOO SMALL ' + Math.round(r.width) + 'x' + Math.round(r.height);
  a.click();
  return 'ok';
};
(async () => {
  const { proc, wsUrl } = await launch();
  const cdp = connect(wsUrl); await cdp.ready;
  await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  let ok = 0, bad = 0;
  for (const start of ['SC-02.html', 'SC-14.html', 'SC-17.html', 'SC-40.html']) {
    const trail = [];
    for (let i = 0; i < 5; i++) {
      await cdp.send('Page.navigate', { url: 'file://' + path.join(SITE, start) });
      await sleep(1100);
      const r = await evaluate(cdp, clickNth, i);
      await sleep(900);
      const url = await evaluate(cdp, () => location.pathname.split('/').pop());
      trail.push(`${i}:${r === 'ok' ? url.replace('.html', '') : r}`);
      // item 0 is the active tab: it must land back on the same page
      const expectSelf = i === 0;
      const good = r === 'ok' && (expectSelf ? url === start : url !== start);
      good ? ok++ : bad++;
    }
    console.log(start.padEnd(12), trail.join('  '));
  }
  console.log(`\nitem berfungsi: ${ok}, gagal: ${bad}`);
  cdp.close(); proc.kill();
})();
