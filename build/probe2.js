const path = require('path');
const { launch, connect, evaluate, sleep } = require('./cdp.js');
(async () => {
  const { proc, wsUrl } = await launch();
  const cdp = connect(wsUrl); await cdp.ready;
  await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  await cdp.send('Page.navigate', { url: 'file://' + path.join(__dirname, 'tmp', 'app.html') });
  await sleep(3000);
  console.log(JSON.stringify(await evaluate(cdp, () => {
    const h = document.body.innerHTML;
    const root = document.getElementById('dc-root');
    const keys = Object.keys(root);
    let insts = [];
    const key = keys.find(k => k.startsWith('__reactContainer'));
    if (key) {
      const walk = (n, d) => {
        if (!n || d > 60) return;
        const sn = n.stateNode;
        if (sn && sn.setState) insts.push({ ctor: sn.constructor?.name, keys: Object.keys(sn).slice(0, 12), hasSets: !!sn.screenSets, state: sn.state ? Object.keys(sn.state).slice(0, 8) : null });
        walk(n.child, d + 1); walk(n.sibling, d + 1);
      };
      walk(root[key], 0);
    }
    return {
      hasSplash: h.includes('Splash'), hasWisatawan: h.includes('Wisatawan'), hasSC01: h.includes('SC-01'),
      containerKeys: keys, insts,
    };
  }), null, 1).slice(0, 3000));
  cdp.close(); proc.kill();
})();
