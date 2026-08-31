// The account area must be reachable and real: Profil and Favorit are pages,
// not dead links, and the booking flow gets from a package to a confirmation.
const path = require('path');
const { launch, connect, evaluate, sleep } = require('./cdp.js');
const SITE = path.resolve(__dirname, '..', 'daluna-site');
const url = f => 'file://' + path.join(SITE, f);

const clickText = t => {
  const art = document.querySelector('.dc-artboard') || document.body;
  const hit = Array.from(art.querySelectorAll('*'))
    .filter(e => !e.closest('.dc-nav') && e.textContent.replace(/\s+/g, ' ').trim().startsWith(t) &&
      getComputedStyle(e).cursor === 'pointer')
    .sort((a, b) => a.textContent.length - b.textContent.length)[0];
  const target = hit || Array.from(art.querySelectorAll('[data-daluna-link]'))
    .find(e => e.textContent.replace(/\s+/g, ' ').trim().startsWith(t));
  if (!target) return 'MISSING';
  target.click();
  return 'OK';
};

(async () => {
  const { proc, wsUrl } = await launch(9340);
  const cdp = connect(wsUrl); await cdp.ready;
  await cdp.send('Page.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  let pass = 0, fail = 0;
  const check = (n, ok, d) => { ok ? pass++ : fail++; console.log(`${ok ? 'PASS ' : 'GAGAL'} ${n}${d ? ' :: ' + d : ''}`); };
  const go = async (f, ms = 2000) => { await cdp.send('Page.navigate', { url: url(f) }); await sleep(ms); };
  const here = () => evaluate(cdp, () => location.pathname.split('/').pop());

  // --- the account sidebar reaches every account page
  for (const [from, label, want] of [
    ['SC-24.html', 'Profil', 'profil.html'],
    ['SC-09.html', 'Favorit', 'favorit.html'],
    ['SC-26.html', 'Profil', 'profil.html'],
    ['SC-10.html', 'Favorit', 'favorit.html'],
  ]) {
    await go(from);
    const r = await evaluate(cdp, clickText, label);
    await sleep(900);
    check(`sidebar ${from} → ${label}`, r === 'OK' && (await here()) === want, r === 'OK' ? await here() : r);
  }

  // --- Favorit adds to the same basket the prototype reads
  await go('favorit.html', 1200);
  await evaluate(cdp, () => { localStorage.removeItem('daluna.cart.v1'); });
  await go('favorit.html', 1200);
  const added = await evaluate(cdp, () => {
    document.querySelectorAll('.dc-add')[0].click();
    document.querySelectorAll('.dc-add')[0].click();
    document.querySelectorAll('.dc-add')[1].click();
    const badge = document.querySelector('.dc-navcart-badge');
    const saved = JSON.parse(localStorage.getItem('daluna.cart.v1')).cartItems;
    return { badge: badge.textContent, shown: badge.style.display, saved };
  });
  check('favorit menambah ke keranjang', added.badge === '3' && added.shown === 'flex',
    JSON.stringify(added.saved));

  await go('SC-24.html');
  const inCart = await evaluate(cdp, () => window.__dalunaApp.state.cartItems
    .map(i => i.title + '×' + i.qty).join(', '));
  check('keranjang menampilkan item dari Favorit',
    inCart.includes('Ubud Tour Half Day×2') && inCart.includes('Nusa Penida Tour×1'), inCart);

  // --- Favorit can be emptied and says so
  await go('favorit.html', 1200);
  const emptied = await evaluate(cdp, () => {
    document.querySelectorAll('.dc-remove').forEach(b => b.click());
    const e = document.querySelector('.dc-empty');
    return { cards: document.querySelectorAll('.dc-fav').length, empty: !e.hidden };
  });
  check('favorit kosong menampilkan pesan', emptied.cards === 0 && emptied.empty, JSON.stringify(emptied));

  // --- the booking flow runs to the end
  await go('SC-24.html');
  check('Keranjang → Checkout', (await evaluate(cdp, clickText, 'Checkout')) === 'OK' &&
    ((await sleep(900)), (await here()) === 'SC-07.html'), await here());
  // the checkout stepper stays in-page, and only its last step leaves for the receipt
  const step = async label => { await evaluate(cdp, clickText, label); await sleep(600); };
  await step('Lanjut ke Pembayaran');
  check('Checkout tetap di halaman sampai langkah terakhir', (await here()) === 'SC-07.html', await here());
  await step('Tinjau Pesanan');
  check('Bayar → Konfirmasi', (await evaluate(cdp, clickText, 'Bayar')) === 'OK' &&
    ((await sleep(900)), (await here()) === 'SC-08.html'), await here());

  await go('SC-05.html');
  check('Detail → Checkout', (await evaluate(cdp, clickText, 'Pesan Sekarang')) === 'OK' &&
    ((await sleep(900)), (await here()) === 'SC-07.html'), await here());

  for (const [screen, label] of [['SC-19.html', 'Lanjutkan ke Checkout'], ['SC-21.html', 'Pesan Paket'],
    ['SC-22.html', 'Pesan —'], ['SC-27.html', 'Pilih Paket']]) {
    await go(screen);
    const r = await evaluate(cdp, clickText, label);
    await sleep(900);
    check(`${screen} “${label.trim()}” → Checkout`, r === 'OK' && (await here()) === 'SC-07.html',
      r === 'OK' ? await here() : r);
  }

  // --- Detail also collects into the basket instead of only booking
  await go('SC-05.html');
  const detail = await evaluate(cdp, () => {
    const before = window.__dalunaApp.state.cartItems.reduce((a, b) => a + b.qty, 0);
    const b = document.querySelector('.dc-detailadd');
    if (!b) return { missing: true };
    b.click();
    return { before, after: window.__dalunaApp.state.cartItems.reduce((a, b) => a + b.qty, 0) };
  });
  check('Detail punya “+ Keranjang”', !detail.missing && detail.after === detail.before + 1,
    JSON.stringify(detail));

  console.log(`\n${pass} lulus, ${fail} gagal`);
  cdp.close(); proc.kill();
})();
