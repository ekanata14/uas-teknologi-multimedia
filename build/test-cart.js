// Verifies the cart really adds up: adding items, quantities, cross-page
// persistence, checkout total, and the reset action.
const path = require('path');
const { launch, connect, evaluate, sleep } = require('./cdp.js');
const SITE = path.resolve(__dirname, '..', 'daluna-site');
const url = f => 'file://' + path.join(SITE, f);

const rupiah = n => 'Rp ' + n.toLocaleString('id-ID');
const cartState = () => {
  const app = window.__dalunaApp;
  if (!app) return null;
  const items = app.state.cartItems;
  return {
    items: items.map(i => ({ title: i.title, qty: i.qty, unit: i.unit })),
    qty: items.reduce((a, b) => a + b.qty, 0),
    sub: items.reduce((a, b) => a + b.unit * b.qty, 0),
  };
};
const badge = () => {
  // the little amber pill next to the cart icon
  const art = document.querySelector('.dc-artboard');
  const el = Array.from(art.querySelectorAll('*')).find(e => {
    if (e.children.length || !/^\d+$/.test(e.textContent.trim())) return false;
    for (let p = e; p && p !== art; p = p.parentElement) {
      const bg = getComputedStyle(p).backgroundColor;
      if (bg === 'rgb(242, 166, 90)') return true;
    }
    return false;
  });
  return el ? Number(el.textContent.trim()) : null;
};
const clickAdd = n => {
  const b = document.querySelectorAll('.dc-addcart')[n];
  if (!b) return 'MISSING';
  const card = b.closest('[data-daluna-link]');
  const price = (card.textContent.match(/Rp\s*([\d.]+)/) || [, '0'])[1];
  b.click();
  return price;
};
const textOf = label => {
  const art = document.querySelector('.dc-artboard');
  const row = Array.from(art.querySelectorAll('div'))
    .filter(d => d.children.length === 2 && d.textContent.trim().startsWith(label)).pop();
  return row ? row.textContent.replace(/\s+/g, ' ').trim() : null;
};

(async () => {
  const { proc, wsUrl } = await launch();
  const cdp = connect(wsUrl); await cdp.ready;
  await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 1000, deviceScaleFactor: 1, mobile: false });
  const errs = [];
  cdp.on('Runtime.exceptionThrown', p => errs.push(String(p.exceptionDetails.text)));
  let pass = 0, fail = 0;
  const check = (name, ok, detail) => { ok ? pass++ : fail++; console.log(`${ok ? 'PASS ' : 'GAGAL'} ${name}${detail ? ' :: ' + detail : ''}`); };

  await cdp.send('Page.navigate', { url: url('SC-04.html') }); await sleep(2000);
  await evaluate(cdp, () => { try { localStorage.clear(); } catch (e) {} });
  await cdp.send('Page.navigate', { url: url('SC-04.html') }); await sleep(2200);

  const before = await evaluate(cdp, cartState);
  const btnCount = await evaluate(cdp, () => document.querySelectorAll('.dc-addcart').length);
  const p1 = await evaluate(cdp, clickAdd, 0); await sleep(500);
  const p2 = await evaluate(cdp, clickAdd, 3); await sleep(600);
  console.log('   (tombol tersedia:', btnCount, '| harga diklik:', p1, p2, ')');
  const after = await evaluate(cdp, cartState);
  const added = Number(p1.replace(/\./g, '')) + Number(p2.replace(/\./g, ''));
  check('tambah 2 item dari kartu katalog',
    after.qty === before.qty + 2 && after.sub === before.sub + added,
    `qty ${before.qty}→${after.qty}, subtotal ${before.sub}→${after.sub} (+${added})`);
  check('badge navbar = jumlah item', await evaluate(cdp, badge) === after.qty, 'badge=' + await evaluate(cdp, badge));

  // cart survives navigation
  await cdp.send('Page.navigate', { url: url('SC-24.html') }); await sleep(2200);
  const onCart = await evaluate(cdp, cartState);
  check('keranjang bertahan antar halaman', onCart.sub === after.sub, `subtotal ${onCart.sub}`);
  const subRow = await evaluate(cdp, textOf, 'Subtotal');
  check('subtotal di layar = hitungan nyata', (subRow || '').includes(rupiah(onCart.sub)), subRow);
  const totalRow = await evaluate(cdp, textOf, 'Total');
  check('total = subtotal + biaya layanan 20.000',
    (totalRow || '').includes(rupiah(onCart.sub + 20000)), totalRow);

  // quantity control recalculates
  await evaluate(cdp, () => {
    const art = document.querySelector('.dc-artboard');
    const plus = Array.from(art.querySelectorAll('*'))
      .filter(e => e.textContent.trim() === '+' && getComputedStyle(e).cursor === 'pointer')[0];
    plus.click();
  });
  await sleep(600);
  const bumped = await evaluate(cdp, cartState);
  const subRow2 = await evaluate(cdp, textOf, 'Subtotal');
  check('ubah qty memperbarui subtotal',
    bumped.qty === onCart.qty + 1 && (subRow2 || '').includes(rupiah(bumped.sub)), subRow2);

  // checkout mirrors the cart
  await cdp.send('Page.navigate', { url: url('SC-07.html') }); await sleep(2300);
  const coState = await evaluate(cdp, cartState);
  const coTotal = await evaluate(cdp, () => {
    const art = document.querySelector('.dc-artboard');
    const row = Array.from(art.querySelectorAll('div'))
      .filter(d => d.children.length === 2 && d.textContent.trim().startsWith('Total')).pop();
    return row ? row.textContent.replace(/\s+/g, ' ').trim() : null;
  });
  check('total checkout = subtotal keranjang + 15.000',
    (coTotal || '').includes(rupiah(coState.sub + 15000)), coTotal);
  const lines = await evaluate(cdp, () => document.querySelectorAll('.dc-cartline').length);
  check('ringkasan checkout merinci tiap item', lines === coState.items.length, `${lines} baris / ${coState.items.length} item`);

  // reload keeps it, reset clears it
  await cdp.send('Page.navigate', { url: url('SC-24.html') }); await sleep(2200);
  const reloaded = await evaluate(cdp, cartState);
  check('bertahan setelah muat ulang', reloaded.sub === coState.sub, `subtotal ${reloaded.sub}`);
  await evaluate(cdp, () => document.querySelector('.dc-cartreset').click());
  await sleep(2500);
  const reset = await evaluate(cdp, cartState);
  check('tombol Kosongkan mengembalikan isi awal',
    reset.items.length === 2 && reset.sub === before.sub, JSON.stringify(reset && reset.items.map(i => i.title)));

  if (errs.length) console.log('\nEXCEPTIONS:', errs.slice(0, 3));
  console.log(`\n${pass} lulus, ${fail} gagal`);
  cdp.close(); proc.kill();
})();
