// The one traveller navbar. Both the prototype screens (via boot.js) and the
// hand-written account pages (profil / favorit) build their header from here,
// so there is exactly one definition of what the bar looks like and does.
(function () {
  var MENU = [['Tour Lokasi', 'SC-19.html'], ['Tour Jam', 'SC-20.html'],
    ['Paket Harian', 'SC-21.html'], ['Airport Transfer', 'SC-22.html'], ['Activity', 'SC-23.html']];

  // The account area, shared by the avatar menu and the account sidebar.
  var ACCOUNT = [
    ['Perjalanan Saya', 'SC-09.html'], ['Keranjang', 'SC-24.html'], ['Favorit', 'favorit.html'],
    ['Chat', 'SC-10.html'], ['Laporan Saya', 'SC-26.html'], ['Profil', 'profil.html'],
  ];

  var INK = '#2B2B2B', DEEP = '#1F4E5F', LINE = '#E3DED6', AMBER = '#F2A65A';

  // The basket the prototype screens persist. The standalone account pages
  // have no React app, so they read and write the same key directly.
  var CART_KEY = 'daluna.cart.v1';
  function loadCart() {
    if (window.__dalunaCart) return window.__dalunaCart.load() || {};
    try { return JSON.parse(localStorage.getItem(CART_KEY) || 'null') || {}; } catch (e) { return {}; }
  }
  function saveCart(state) {
    if (window.__dalunaCart) return window.__dalunaCart.save(state);
    try { localStorage.setItem(CART_KEY, JSON.stringify(state)); } catch (e) {}
  }

  // Live app state when a prototype screen is running, the saved basket
  // otherwise.
  function cartQty() {
    var app = window.__dalunaApp;
    var items = (app && app.state && app.state.cartItems) || loadCart().cartItems || [];
    return items.reduce(function (a, b) { return a + (b.qty || 0); }, 0);
  }

  function el(tag, css, text) {
    var n = document.createElement(tag);
    if (css) n.style.cssText = css;
    if (text != null) n.textContent = text;
    return n;
  }

  // The DALUNA wordmark, with its crescent — identical on every screen.
  function logo() {
    var a = el('a', 'display:flex;align-items:center;gap:5px;text-decoration:none;flex:0 0 auto');
    a.href = 'SC-02.html';
    a.className = 'dc-logo';
    a.appendChild(el('span', "font-family:'Poppins',sans-serif;font-weight:700;font-size:20px;" +
      'color:' + DEEP + ';letter-spacing:0.08em', 'DALUNA'));
    a.appendChild(el('span', 'font-size:16px;color:' + AMBER, '☾'));
    return a;
  }

  // A screen's own header may ship the wordmark without the crescent (or with
  // no link on it); make it match rather than adding a second logo.
  function normaliseLogo(head) {
    var mark = Array.prototype.slice.call(head.querySelectorAll('span,div'))
      .filter(function (n) { return !n.children.length && n.textContent.trim() === 'DALUNA'; })[0];
    if (!mark) return;
    var next = mark.nextElementSibling;
    if (!next || next.textContent.trim() !== '☾') {
      mark.insertAdjacentElement('afterend', el('span', 'font-size:16px;color:' + AMBER, '☾'));
    }
    mark.style.cursor = 'pointer';
  }

  function avatarMenu() {
    var wrap = el('div', 'position:relative;display:flex;align-items:center');
    wrap.className = 'dc-profile';

    var btn = document.createElement('button');
    btn.className = 'dc-avatar';
    btn.type = 'button';
    btn.title = 'Akun saya';
    btn.setAttribute('aria-haspopup', 'true');
    btn.setAttribute('aria-expanded', 'false');
    btn.textContent = 'RF';
    btn.style.cssText = 'width:32px;height:32px;border-radius:50%;background:#D7EEED;color:' + DEEP + ';' +
      'border:1px solid ' + LINE + ';display:flex;align-items:center;justify-content:center;' +
      "font:700 12px/1 'Inter',sans-serif;cursor:pointer;padding:0";
    wrap.appendChild(btn);

    var pop = el('div', 'position:absolute;top:calc(100% + 10px);right:0;min-width:206px;z-index:2000;' +
      'background:#FFFFFF;border:1px solid ' + LINE + ';border-radius:12px;padding:8px;' +
      'box-shadow:0 12px 30px rgba(31,78,95,.16);display:none');
    pop.className = 'dc-profile-menu';

    var head = el('div', 'padding:8px 10px 10px;border-bottom:1px solid ' + LINE + ';margin-bottom:6px');
    head.appendChild(el('div', "font:600 14px/1.3 'Inter',sans-serif;color:" + INK, 'Rina Fitria'));
    head.appendChild(el('div', "font:400 12px/1.4 'Inter',sans-serif;color:#7A7268", 'rina@daluna.id'));
    pop.appendChild(head);

    ACCOUNT.forEach(function (m) {
      var a = el('a', 'display:block;padding:8px 10px;border-radius:8px;text-decoration:none;' +
        "font:500 14px/1.3 'Inter',sans-serif;color:" + INK, m[0]);
      a.href = m[1];
      a.addEventListener('mouseenter', function () { a.style.background = '#F2F7F7'; });
      a.addEventListener('mouseleave', function () { a.style.background = 'transparent'; });
      pop.appendChild(a);
    });

    var out = el('a', 'display:block;margin-top:6px;padding:8px 10px;border-top:1px solid ' + LINE + ';' +
      "text-decoration:none;font:500 14px/1.3 'Inter',sans-serif;color:#B3261E", 'Keluar');
    out.href = 'SC-03.html';
    pop.appendChild(out);
    wrap.appendChild(pop);

    var open = function (v) {
      pop.style.display = v ? 'block' : 'none';
      btn.setAttribute('aria-expanded', v ? 'true' : 'false');
    };
    btn.addEventListener('click', function (ev) {
      ev.preventDefault(); ev.stopPropagation();
      open(pop.style.display === 'none');
    }, true);
    document.addEventListener('click', function (ev) {
      if (!wrap.contains(ev.target)) open(false);
    }, true);
    document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') open(false); });
    return wrap;
  }

  // The right-hand half of the bar: categories, language, cart, account.
  function buildNav(code) {
    var bar = el('div', "margin-left:auto;display:flex;align-items:center;gap:22px;font-family:'Inter',sans-serif");
    bar.className = 'dc-nav';
    bar._dcWired = 1;

    var menu = el('div', 'display:flex;align-items:center;gap:22px');
    menu.className = 'dc-topmenu';
    MENU.forEach(function (m) {
      var a = el('a', 'font-size:14px;color:' + INK + ';text-decoration:none;white-space:nowrap', m[0]);
      a.href = m[1];
      if (m[1] === code + '.html') { a.style.color = DEEP; a.style.fontWeight = '600'; }
      menu.appendChild(a);
    });
    bar.appendChild(menu);

    bar.appendChild(el('span', 'font-size:12px;color:' + INK + ';border:1px solid ' + LINE + ';' +
      'border-radius:8px;padding:5px 10px;white-space:nowrap', 'ID / EN'));

    var cart = el('a', 'position:relative;display:flex;align-items:center;text-decoration:none;font-size:19px');
    cart.href = 'SC-24.html';
    cart.title = 'Keranjang';
    cart.className = 'dc-navcart';
    cart.textContent = '🛒';
    var q = cartQty();
    var badge = el('span', 'position:absolute;top:-7px;right:-9px;min-width:18px;height:18px;padding:0 4px;' +
      'border-radius:999px;background:' + AMBER + ';color:' + INK + ';font-size:11px;font-weight:700;' +
      'display:' + (q ? 'flex' : 'none') + ';align-items:center;justify-content:center', String(q));
    badge.className = 'dc-navcart-badge';
    cart.appendChild(badge);
    bar.appendChild(cart);

    bar.appendChild(avatarMenu());
    return bar;
  }

  // Keep an already-built bar's badge in step with the basket.
  function syncBadge(bar) {
    var b = bar && bar.querySelector('.dc-navcart-badge');
    if (!b) return;
    var q = cartQty();
    b.textContent = String(q);
    b.style.display = q ? 'flex' : 'none';
  }

  // A whole header, for pages that have none of their own.
  function buildHeader(code) {
    var head = el('div', 'position:relative;z-index:1000;height:72px;flex:0 0 auto;background:#FFFFFF;' +
      'border-bottom:1px solid ' + LINE + ';display:flex;align-items:center;gap:14px;padding:0 56px');
    head.className = 'dc-header';
    head._dcWired = 1;
    head.appendChild(logo());
    head.appendChild(buildNav(code));
    return head;
  }

  // The account shell's left column (Perjalanan Saya … Profil).
  function buildSidebar(activeHref) {
    var side = el('aside', 'flex:0 0 272px;width:272px;background:#FFFFFF;border-right:1px solid ' + LINE + ';' +
      'padding:24px 16px;display:flex;flex-direction:column;gap:4px;min-height:calc(100vh - 72px)');
    side.className = 'dc-accountnav';
    ACCOUNT.forEach(function (m) {
      var on = m[1] === activeHref;
      var a = el('a', 'display:block;padding:11px 18px;border-radius:10px;text-decoration:none;' +
        "font:" + (on ? '600' : '400') + " 15px/1.3 'Inter',sans-serif;" +
        'color:' + (on ? DEEP : INK) + ';background:' + (on ? '#E8F1F2' : 'transparent'), m[0]);
      a.href = m[1];
      side.appendChild(a);
    });
    return side;
  }

  window.DalunaNav = {
    MENU: MENU, ACCOUNT: ACCOUNT, cartQty: cartQty, loadCart: loadCart, saveCart: saveCart, logo: logo, normaliseLogo: normaliseLogo,
    buildNav: buildNav, syncBadge: syncBadge, buildHeader: buildHeader, buildSidebar: buildSidebar,
  };
})();
