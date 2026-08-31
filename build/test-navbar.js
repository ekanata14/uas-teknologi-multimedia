// The traveller navbar must be present and identical everywhere, and its cart
// and profile must actually go somewhere.
const path = require('path'), fs = require('fs');
const { launch, connect, evaluate, sleep } = require('./cdp.js');
const SITE = path.resolve(__dirname, '..', 'daluna-site');
const url = f => 'file://' + path.join(SITE, f);
const TRAVELLER = ['SC-02', 'SC-04', 'SC-05', 'SC-06', 'SC-07', 'SC-08', 'SC-09', 'SC-10', 'SC-11',
  'SC-12', 'SC-18', 'SC-19', 'SC-20', 'SC-21', 'SC-22', 'SC-23', 'SC-24', 'SC-25', 'SC-26', 'SC-27'];
const OTHER = ['SC-14', 'SC-17', 'SC-41'];   // driver / admin / superadmin shells

const inspect = () => {
  const art = document.querySelector('.dc-artboard');
  const own = document.querySelector('.dc-nav');
  const txt = art ? art.textContent.replace(/\s+/g, ' ') : '';
  const cartLink = art && art.querySelector('.dc-nav a.dc-navcart');
  const profBtn = art && art.querySelector('.dc-nav .dc-profile .dc-avatar');
  const badge = document.querySelector('.dc-navcart-badge');
  const menuCount = own ? own.querySelectorAll('.dc-topmenu a').length : 0;
  return {
    hasNav: !!own,
    injected: !!own,
    menu: menuCount,
    cart: !!cartLink, profile: !!profBtn,
    badge: badge ? badge.textContent : null,
    menuVisible: own ? getComputedStyle(own.querySelector('.dc-topmenu')).display !== 'none' : null,
  };
};

(async () => {
  const { proc, wsUrl } = await launch();
  const cdp = connect(wsUrl); await cdp.ready;
  await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  let pass = 0, fail = 0;
  const check = (n, ok, d) => { ok ? pass++ : fail++; console.log(`${ok ? 'PASS ' : 'GAGAL'} ${n}${d ? ' :: ' + d : ''}`); };

  let missing = [];
  for (const c of TRAVELLER) {
    await cdp.send('Page.navigate', { url: url(c + '.html') }); await sleep(1700);
    const r = await evaluate(cdp, inspect);
    if (!(r.hasNav && r.menu === 5 && r.cart && r.profile)) missing.push(`${c}(nav=${r.hasNav},menu=${r.menu},cart=${r.cart},profil=${r.profile})`);
  }
  check(`navbar lengkap di ${TRAVELLER.length} layar wisatawan`, missing.length === 0, missing.join(' '));

  for (const c of OTHER) {
    await cdp.send('Page.navigate', { url: url(c + '.html') }); await sleep(1700);
    const r = await evaluate(cdp, inspect);
    check(`${c} (peran lain) tidak kebagian navbar wisatawan`, !r.injected);
  }

  // cart icon navigates, profile navigates
  await cdp.send('Page.navigate', { url: url('SC-05.html') }); await sleep(1900);
  await evaluate(cdp, () => document.querySelector('.dc-nav a[href="SC-24.html"]').click());
  await sleep(900);
  check('ikon keranjang membuka Keranjang', await evaluate(cdp, () => location.pathname.endsWith('SC-24.html')));

  await cdp.send('Page.navigate', { url: url('SC-19.html') }); await sleep(1900);
  const menu = await evaluate(cdp, () => {
    const shown = () => getComputedStyle(document.querySelector('.dc-profile-menu')).display !== 'none';
    const before = shown();
    document.querySelector('.dc-avatar').click();
    const open = shown();
    const items = Array.from(document.querySelectorAll('.dc-profile-menu a')).map(a => a.getAttribute('href'));
    document.body.click();
    return { before, open, closed: !shown(), items };
  });
  check('menu profil buka-tutup', menu.before === false && menu.open && menu.closed);
  check('menu profil memuat seluruh area akun',
    ['SC-09.html', 'SC-24.html', 'favorit.html', 'SC-10.html', 'SC-26.html', 'profil.html', 'SC-03.html']
      .every(h => menu.items.includes(h)), menu.items.join(' '));
  await evaluate(cdp, () => {
    document.querySelector('.dc-avatar').click();
    document.querySelector('.dc-profile-menu a[href="profil.html"]').click();
  });
  await sleep(900);
  check('menu profil membuka halaman Profil', await evaluate(cdp, () => location.pathname.endsWith('profil.html')));

  // Beranda shipped its own navbar; it must now carry the shared one instead
  await cdp.send('Page.navigate', { url: url('SC-02.html') }); await sleep(1900);
  const home = await evaluate(cdp, () => {
    const art = document.querySelector('.dc-artboard');
    const bars = art.querySelectorAll('.dc-nav');
    const pills = Array.from(art.querySelectorAll('div,span'))
      .filter(d => !d.children.length && d.textContent.replace(/\s+/g, ' ').trim() === 'ID / EN');
    return { bars: bars.length, pills: pills.length, sig: bars[0] ? bars[0].textContent.replace(/\s+/g, ' ').trim() : '' };
  });
  check('Beranda memakai navbar bersama, bukan dua navbar', home.bars === 1 && home.pills === 1,
    JSON.stringify({ bars: home.bars, pills: home.pills }));
  await evaluate(cdp, () => document.querySelector('.dc-nav a.dc-navcart').click());
  await sleep(900);
  check('keranjang di Beranda membuka Keranjang', await evaluate(cdp, () => location.pathname.endsWith('SC-24.html')));

  // badge follows the real cart
  await cdp.send('Page.navigate', { url: url('SC-04.html') }); await sleep(1900);
  const before = await evaluate(cdp, () => window.__dalunaApp.state.cartItems.reduce((a, b) => a + b.qty, 0));
  await evaluate(cdp, () => document.querySelectorAll('.dc-addcart')[1].click());
  await sleep(700);
  const after = await evaluate(cdp, inspect);
  check('badge keranjang ikut bertambah', Number(after.badge) === before + 1, `badge=${after.badge} (sebelum ${before})`);

  // phones: menu collapses, cart and profile stay
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await cdp.send('Page.navigate', { url: url('SC-05.html') }); await sleep(1900);
  const m = await evaluate(cdp, inspect);
  check('di ponsel menu disembunyikan, keranjang & profil tetap', m.menuVisible === false && m.cart && m.profile,
    `menuVisible=${m.menuVisible}`);

  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  const sig = async c => {
    await cdp.send('Page.navigate', { url: url(c) }); await sleep(1900);
    return evaluate(cdp, () => {
      const bar = document.querySelector('.dc-nav');
      if (!bar) return 'MISSING';
      return Array.from(bar.querySelectorAll('.dc-topmenu a')).map(a => a.getAttribute('href')).join(',') +
        '|' + bar.querySelector('a.dc-navcart').getAttribute('href') +
        '|' + !!bar.querySelector('.dc-avatar');
    });
  };
  const base = await sig('SC-02.html');
  const odd = [];
  for (const c of ['SC-05.html', 'SC-11.html', 'SC-24.html', 'profil.html', 'favorit.html']) {
    const v = await sig(c);
    if (v !== base) odd.push(c + '=' + v);
  }
  check('navbar identik di layar prototipe dan halaman akun', odd.length === 0, odd.join(' ') || base);

  console.log(`\n${pass} lulus, ${fail} gagal`);
  cdp.close(); proc.kill();
})();
