// Lists every pointer-cursor element text per snapshot (the prototype marks
// clickables with cursor:pointer), so link targets can be mapped.
const fs = require('fs'), path = require('path');
const { launch, connect, evaluate, sleep } = require('./cdp.js');
const RAW = path.join(__dirname, 'tmp', 'raw');
(async () => {
  const index = JSON.parse(fs.readFileSync(path.join(RAW, '_index.json'), 'utf8'));
  const { proc, wsUrl } = await launch();
  const cdp = connect(wsUrl); await cdp.ready;
  await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  const out = {};
  for (const e of index) {
    await cdp.send('Page.navigate', { url: 'file://' + path.join(__dirname, '..', 'daluna-site', e.file) });
    await sleep(500);
    out[e.file] = await evaluate(cdp, () => {
      const seen = [];
      for (const el of document.querySelectorAll('.stage *')) {
        if (getComputedStyle(el).cursor !== 'pointer') continue;
        if (el.parentElement && getComputedStyle(el.parentElement).cursor === 'pointer') continue;
        const t = el.textContent.trim().replace(/\s+/g, ' ').slice(0, 48);
        if (t && !seen.includes(t)) seen.push(t);
      }
      return seen;
    });
  }
  fs.writeFileSync(path.join(RAW, '_clickables.json'), JSON.stringify(out, null, 1));
  cdp.close(); proc.kill();
  console.log('done');
})();
