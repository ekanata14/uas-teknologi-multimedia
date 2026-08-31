const path = require('path');
const { launch, connect, evaluate, sleep } = require('./cdp.js');

(async () => {
  const { proc, wsUrl } = await launch();
  const cdp = connect(wsUrl);
  await cdp.ready;
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  cdp.on('Runtime.consoleAPICalled', p => console.log('[console]', p.type, p.args.map(a => a.value ?? a.description).join(' ')));
  await cdp.send('Page.navigate', { url: 'file://' + path.join(__dirname, 'tmp', 'app.html') });
  await sleep(3000);
  const info = await evaluate(cdp, () => ({
    title: document.title,
    bodyLen: document.body.innerHTML.length,
    artboards: document.querySelectorAll('div[style*="1440px"]').length,
    sidebarCodes: Array.from(document.querySelectorAll('div')).filter(d => /^(SC-[\dAB]+[ab]?|DS)$/.test(d.textContent.trim()) && d.children.length === 0).map(d => d.textContent.trim()).slice(0, 60),
    roleTabs: Array.from(document.querySelectorAll('div')).filter(d => d.children.length === 0 && ['Wisatawan','Driver','Admin','Superadmin'].includes(d.textContent.trim())).map(d => d.textContent.trim()),
    err: document.getElementById('__bundler_err')?.textContent || null,
    react: typeof window.React, dom: typeof window.ReactDOM,
    head: document.body.innerHTML.slice(0, 600),
    xdc: document.querySelectorAll('x-dc').length,
    leafTexts: Array.from(document.querySelectorAll('div')).filter(d => d.children.length === 0 && d.textContent.trim()).map(d => d.textContent.trim()).slice(0, 40),
    inst: (() => {
      const root = document.getElementById('dc-root');
      const key = Object.keys(root).find(k => k.startsWith('__reactContainer'));
      if (!key) return 'no container key: ' + Object.keys(root).join(',');
      let f = root[key], seen = 0;
      const found = [];
      const walk = n => { if (!n || seen++ > 400) return; if (n.stateNode && n.stateNode.setState && n.stateNode.screenSets) found.push(Object.keys(n.stateNode.screenSets)); walk(n.child); walk(n.sibling); };
      walk(f);
      return found.length ? found[0] : 'not found';
    })(),
  }));
  console.log(JSON.stringify(info, null, 1).slice(0, 2000));
  cdp.close(); proc.kill();
})();
