// Chrome for the hand-written account pages (Profil, Favorit): the same navbar
// and the same account sidebar the prototype screens get, around a page's own
// <main data-account="…"> content.
(function () {
  function boot() {
    var main = document.querySelector('main[data-account]');
    if (!main || !window.DalunaNav) return;
    var active = main.getAttribute('data-account');

    var head = window.DalunaNav.buildHeader(null);
    var shell = document.createElement('div');
    shell.className = 'dc-accountshell';
    shell.style.cssText = 'display:flex;align-items:stretch;min-height:calc(100vh - 72px)';
    shell.appendChild(window.DalunaNav.buildSidebar(active));

    main.parentNode.insertBefore(head, main);
    main.parentNode.insertBefore(shell, main);
    shell.appendChild(main);
    wireToasts();
    wireFavourites(head);
    document.documentElement.classList.add('dc-ready');
  }

  function toast(msg) {
    var old = document.querySelector('.dc-toast');
    if (old) old.remove();
    var t = document.createElement('div');
    t.className = 'dc-toast';
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 2200);
  }

  // Placeholder controls say so out loud instead of silently doing nothing.
  function wireToasts() {
    var els = document.querySelectorAll('[data-toast]');
    for (var i = 0; i < els.length; i++) {
      (function (el) {
        el.addEventListener('click', function (ev) {
          ev.preventDefault();
          toast(el.getAttribute('data-toast'));
        });
      })(els[i]);
    }
  }

  // Favorit: add to the same saved basket the prototype screens read, and
  // remove cards from the list.
  function addToCart(id, title, unit) {
    var state = window.DalunaNav.loadCart();
    var items = state.cartItems || [];
    var hit = null;
    for (var i = 0; i < items.length; i++) if (items[i].id === id) hit = items[i];
    if (hit) hit.qty += 1;
    else items.push({ id: id, title: title, unit: unit, qty: 1 });
    state.cartItems = items;
    window.DalunaNav.saveCart(state);
    return items.reduce(function (a, b) { return a + b.qty; }, 0);
  }

  function wireFavourites(head) {
    var bar = head.querySelector('.dc-nav');
    var cards = document.querySelectorAll('.dc-fav');
    for (var i = 0; i < cards.length; i++) {
      (function (card) {
        var title = card.getAttribute('data-title');
        var unit = parseInt(card.getAttribute('data-price'), 10);
        var id = 'fav-' + title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
        var add = card.querySelector('.dc-add');
        if (add) add.addEventListener('click', function () {
          addToCart(id, title, unit);
          window.DalunaNav.syncBadge(bar);
          toast(title + ' ditambahkan ke keranjang');
        });
        var rm = card.querySelector('.dc-remove');
        if (rm) rm.addEventListener('click', function () {
          card.remove();
          toast(title + ' dihapus dari favorit');
          checkEmpty();
        });
      })(cards[i]);
    }
    checkEmpty();
  }

  function checkEmpty() {
    var empty = document.querySelector('.dc-empty');
    var list = document.querySelector('.dc-favs');
    if (!empty || !list) return;
    var none = !list.children.length;
    empty.hidden = !none;
    list.style.display = none ? 'none' : '';
  }
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', boot);
  else boot();
})();
