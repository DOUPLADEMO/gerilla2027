/* GMK pénztár – a SalesAutopilot (mailmaster) űrlap betöltése a #gmk-mmform helyre.
   Az eredeti beágyazó kód változatlanul az assets/mmform/gmk-mmform.html fájlban van.
   Sorrend: előbb az űrlap HTML-je és a stílusok kerülnek be, utána a scriptek az eredeti sorrendben futnak,
   így a scriptek "document ready" kódja már megtalálja az űrlapot (mint egy normál oldalbetöltésnél). */
(function () {
  var SRC = 'assets/mmform/gmk-mmform.html';
  var SKIN = 'assets/mmform/mmform-skin.css';
  var started = false;

  function runScripts(list, i, done) {
    if (i >= list.length) { done(); return; }
    var old = list[i], s = document.createElement('script');
    for (var a = 0; a < old.attributes.length; a++) s.setAttribute(old.attributes[a].name, old.attributes[a].value);
    if (old.src) {
      s.onload = s.onerror = function () { runScripts(list, i + 1, done); };
      document.head.appendChild(s);
    } else {
      s.text = old.textContent;
      document.head.appendChild(s);
      runScripts(list, i + 1, done);
    }
  }

  function polish(slot) {
    // a kosár és a logók már a pénztároldalon vannak: az űrlap saját összesítőjét elrejtjük (a DOM-ban marad)
    ['.titlepart', '#producttable-container', '.ordertotalcontainer'].forEach(function (q) {
      var el = slot.querySelector(q); if (el) el.classList.add('gmk-hide');
    });
    var bank = slot.querySelector('img[src*="bankcard_logo"]');
    if (bank) { var d = bank.closest('div[style]') || bank.parentNode; d.classList.add('gmk-hide'); }
    // lépés-címek a pénztár dizájnjára
    slot.querySelectorAll('.formrowcontainer[id^="containertextbox"]').forEach(function (row) {
      var t = (row.textContent || '').replace(/\s+/g, ' ').trim(), m = t.match(/^(\d+)\.\s*LÉPÉS:\s*(.+)$/i);
      if (m) { row.classList.add('gmk-step'); row.innerHTML = '<h3 class="gmk-step-h"><span>' + m[1] + '</span>' + m[2] + '</h3>'; }
      else row.classList.add('gmk-full');
    });
    // kétoszlopos mezők, automatikus kitöltés, mobil billentyűzet
    var ac = { mssys_lastname: 'family-name', mssys_firstname: 'given-name', email: 'email', mssys_phone: 'tel', mssys_bill_company: 'organization', mssys_bill_zip: 'postal-code', mssys_bill_city: 'address-level2', mssys_bill_address: 'street-address', mssys_postal_zip: 'shipping postal-code', mssys_postal_city: 'shipping address-level2', mssys_postal_address: 'shipping street-address' };
    var ph = { mssys_lastname: 'pl. Kovács', mssys_firstname: 'pl. Anna', email: 'pl. anna.kovacs@gmail.com', mssys_phone: 'pl. +36 30 123 4567', mssys_vat_number: '12345678-1-42', mssys_bill_company: 'Számlán szereplő név', mssys_bill_zip: 'pl. 1094', mssys_bill_city: 'pl. Budapest', mssys_bill_address: 'pl. Márton utca 37.', mssys_postal_zip: 'pl. 1094', mssys_postal_city: 'pl. Budapest', mssys_postal_address: 'pl. Márton utca 37.' };
    slot.querySelectorAll('.formrowcontainer').forEach(function (row) {
      var inp = row.querySelector('input[type="text"],input[type="email"],input[type="tel"]');
      if (inp && row.querySelector('label.formlabel')) {
        row.classList.add('gmk-half');
        if (ac[inp.name] && !inp.getAttribute('autocomplete')) inp.setAttribute('autocomplete', ac[inp.name]);
        if (ph[inp.name] && !inp.getAttribute('placeholder')) inp.setAttribute('placeholder', ph[inp.name]);
        if (/zip/.test(inp.name)) inp.setAttribute('inputmode', 'numeric');
      }
      if (row.querySelector('input[type="checkbox"]')) row.classList.add('gmk-check');
    });
    // a "+" jel figyelmeztetése a telefonszám után kerüljön, hogy a mezők párban maradjanak
    var plus = slot.querySelector('#plus-error-message'), phone = slot.querySelector('#containermssys_phone');
    if (plus && phone) { var row = plus.closest('.formrowcontainer'); if (row) phone.parentNode.insertBefore(row, phone.nextSibling); }
  }

  var holder = null;
  function attach() {
    var slot = document.getElementById('gmk-mmform');
    if (slot && holder && holder.parentNode !== slot) { slot.innerHTML = ''; slot.appendChild(holder); }
    return slot;
  }

  function load(slot) {
    started = true;
    holder = document.createElement('div');
    holder.className = 'gmk-mm-holder';
    holder.innerHTML = '<div class="gmk-mm-loading">Űrlap betöltése…</div>';
    attach();
    // a pénztároldal sablonja újrarajzolhatja a helyet: ilyenkor ugyanazt az űrlapot tesszük vissza
    new MutationObserver(attach).observe(document.body, { childList: true, subtree: true });
    var skin = document.createElement('link'); skin.rel = 'stylesheet'; skin.href = SKIN;
    fetch(SRC, { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); }).then(function (code) {
      var tpl = document.createElement('template'); tpl.innerHTML = code;
      var scripts = Array.prototype.slice.call(tpl.content.querySelectorAll('script'));
      scripts.forEach(function (s) { s.parentNode.removeChild(s); });
      holder.innerHTML = '';
      holder.appendChild(tpl.content);
      holder.appendChild(skin); // a saját stílus az eredeti után jön, így felülírja
      attach();
      polish(holder);
      runScripts(scripts, 0, function () {
        // az űrlap kezdeti beállítása (feltételes mezők, beküldés-előkészítés) az ablak load eseményére fut, ami itt már lezajlott
        try { if (window.mmjQuery) window.mmjQuery(window).trigger('load'); } catch (e) {}
        holder.classList.add('gmk-mm-ready');
      });
    }).catch(function () {
      holder.innerHTML = '<div class="gmk-mm-loading">Az űrlap most nem töltődött be. Csatlakozni a <a href="https://gerillamentorklub.hu/#form" target="_blank" rel="noopener">gerillamentorklub.hu</a> oldalon is tudsz.</div>';
    });
  }

  // csak akkor töltünk, ha a pénztár sablonja már a végleges tartalommal megjelent, és 700 ms-ig nem változott
  var quietT = null, obs = null;
  function settled() {
    if (started) return;
    var slot = document.getElementById('gmk-mmform'), cart = document.getElementById('penztar');
    if (slot && cart && /Kosarad/.test(cart.textContent || '')) { if (obs) obs.disconnect(); load(slot); }
  }
  function tick() {
    if (started) return;
    obs = new MutationObserver(function () { clearTimeout(quietT); quietT = setTimeout(settled, 700); });
    obs.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
    quietT = setTimeout(settled, 700);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', tick); else tick();
})();
