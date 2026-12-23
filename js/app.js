(function () {
  'use strict';

  const WA_NUMBER = '352691625058';
  const ORDER_EMAIL = 'doriantoto+cake@gmail.com';
  const W3F_ACCESS_KEY = '45e8e8fc-4ce6-40ca-b967-e4027205f177';
  const BOOKINGS_API = 'https://script.google.com/macros/s/AKfycbznK7nvTDk85EkpDA-oRDd0CYFTehr0gpuwzKkrZGsyvLkho4a9-uUdY_sy5rQi68ji/exec';
  const MAX_CAKES_PER_DATE = 2;
  const LEAD_DAYS_SINGLE = 6;
  const LEAD_DAYS_TIERS = 15;
  const CLOSED_WEEKDAYS = [0];
  const state = {
    lang: localStorage.getItem('lang') || 'fr',
    model: null,
    tiers: 1,
    flavors: ['vanille'],
    flavorOther: '',
    placement: 'top',
    photo: false,
    photoData: null,
    extra: false,
    booked: {},
    lastBookingSig: null
  };

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  function t(key) {
    return (I18N[state.lang] && I18N[state.lang][key]) || I18N.fr[key] || key;
  }

  function applyLang() {
    document.documentElement.lang = state.lang;
    $$('[data-i18n]').forEach((el) => {
      el.textContent = t(el.dataset.i18n);
    });
    $$('[data-i18n-ph]').forEach((el) => {
      el.placeholder = t(el.dataset.i18nPh);
    });
    const toggle = $$('.lang-btn');
    toggle.forEach((btn) => btn.classList.toggle('lang-active', btn.dataset.lang === state.lang));
    $$('.model-caption').forEach((el) => {
      el.textContent = `${t('model.word')} ${el.dataset.idx}`;
    });
    renderOccasions();
    renderFlavorRows();
    renderSummary();
    updateWaLink();
    updateContactWa();
  }

  $$('.lang-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (state.lang === btn.dataset.lang) return;
      state.lang = btn.dataset.lang;
      localStorage.setItem('lang', state.lang);
      applyLang();
    });
  });

  const revealObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add('in');
          if (e.target.id === 'process-cake') e.target.classList.add('in');
          revealObserver.unobserve(e.target);
        }
      });
    },
    { threshold: 0.15 }
  );

  function initReveals() {
    $$('.reveal').forEach((el) => revealObserver.observe(el));
    const cake = $('#process-cake');
    if (cake) {
      new IntersectionObserver(
        (entries, obs) => {
          entries.forEach((e) => {
            if (e.isIntersecting) {
              cake.classList.add('in');
              obs.disconnect();
            }
          });
        },
        { threshold: 0.4 }
      ).observe(cake);
    }
  }

  function initModels() {
    const scroller = $('#model-scroller');
    const cards = MODELS.map((src, i) => `
      <button class="model-card" data-model="${i}" type="button">
        <img src="${src}" alt="${t('model.word')} ${String(i + 1).padStart(2, '0')}" loading="lazy" decoding="async">
        <span class="model-caption" data-idx="${String(i + 1).padStart(2, '0')}">${t('model.word')} ${String(i + 1).padStart(2, '0')}</span>
      </button>
    `).join('');
    scroller.innerHTML = cards + `
      <button class="model-card" data-model="custom" type="button">
        <span class="custom-card">✨<br>✏️</span>
        <span data-i18n="model.other">${t('model.other')}</span>
      </button>
    `;
    scroller.addEventListener('click', (e) => {
      const card = e.target.closest('.model-card');
      if (!card) return;
      $$('.model-card').forEach((c) => c.classList.remove('active'));
      card.classList.add('active');
      state.model = card.dataset.model === 'custom' ? 'custom' : Number(card.dataset.model);
      renderSummary();
      updateWaLink();
    });
  }

  function initTiers() {
    $('#tier-picker').addEventListener('click', (e) => {
      const btn = e.target.closest('.tier-btn');
      if (!btn) return;
      $$('.tier-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.tiers = Number(btn.dataset.tiers);
      state.flavors = state.flavors.slice(0, state.tiers);
      while (state.flavors.length < state.tiers) state.flavors.push('vanille');
      renderPreview();
      renderFlavorRows();
      renderSummary();
      updateWaLink();
      updateDateMin();
      validateDate(false);
    });
    renderPreview();
  }

  const PREVIEW_W = { 1: [222], 2: [240, 184], 3: [254, 204, 154] };
  const PREVIEW_H = { 1: [112], 2: [84, 78], 3: [70, 66, 62] };

  function renderPreview() {
    const preview = $('#cake-preview');
    const wv = PREVIEW_W[state.tiers];
    const hv = PREVIEW_H[state.tiers];
    const ordered = state.flavors.slice(0, state.tiers);

    /* Construction de haut en bas dans le DOM ; apparition : étage du bas d'abord */
    let html = '';
    if (state.tiers > 1) {
      html += `<div class="tier-heart" style="animation-delay:${state.tiers * 130}ms">♥</div>`;
    }
    for (let j = state.tiers - 1; j >= 0; j--) {
      const f = FLAVORS.find((x) => x.id === ordered[j]) || FLAVORS[0];
      const delay = j * 130;
      html += `<div class="pv-tier" role="img" aria-label="${escapeHtml(t('flavor.' + f.id))}" style="width:${wv[j]}px;height:${hv[j]}px;animation-delay:${delay}ms;background-color:${f.colors[1]};background-image:linear-gradient(180deg,${f.colors[0]} 0%,${f.colors[1]} 78%)"></div>`;
    }
    html += '<div class="cake-plate" aria-hidden="true"></div>';
    const chips = ordered
      .map((id, i) => {
        const f = FLAVORS.find((x) => x.id === id) || FLAVORS[0];
        const name = t('flavor.' + f.id);
        const lbl = state.tiers > 1 ? `${t('tier.pos' + (i + 1))} : ${name}` : name;
        return `<span><i style="background:linear-gradient(150deg,${f.colors[0]},${f.colors[1]})"></i>${escapeHtml(lbl)}</span>`;
      })
      .join('');
    html += `<div class="pv-flavors">${chips}</div>`;
    preview.innerHTML = html;
    preview.classList.remove('building');
    void preview.offsetWidth;
    preview.classList.add('building');
    $('#preview-hint').textContent = t('preview.hintPicked');
    const modelLabel = state.model === null
      ? t('model.none')
      : state.model === 'custom'
        ? t('model.other')
        : `${t('model.word')} ${String(state.model + 1).padStart(2, '0')}`;
    $('#lp-model').textContent = `${modelLabel} · ${t('tier.' + state.tiers)}`;
  }

  const FLAVOR_THUMBS = {};

  function flavorThumb(id) {
    if (FLAVOR_THUMBS[id]) return FLAVOR_THUMBS[id];
    const c = document.createElement('canvas');
    c.width = 96; c.height = 96;
    const x = c.getContext('2d');
    const rr = (a, b, w, h, r) => { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); };
    const shadow = x.createRadialGradient(48, 80, 4, 48, 80, 30);
    shadow.addColorStop(0, 'rgba(0,0,0,0.4)');
    shadow.addColorStop(1, 'rgba(0,0,0,0)');
    x.save();
    x.translate(0, 4); x.scale(1, 0.32); x.translate(0, -4);
    x.fillStyle = shadow;
    x.beginPath(); x.arc(48, 80, 30, 0, Math.PI * 2); x.fill();
    x.restore();

    if (id === 'fraise') {
      const g = x.createLinearGradient(48, 18, 48, 76);
      g.addColorStop(0, '#ff97a8'); g.addColorStop(1, '#d94f63');
      x.fillStyle = g;
      x.beginPath();
      x.moveTo(48, 76);
      x.quadraticCurveTo(16, 56, 18, 38);
      x.quadraticCurveTo(20, 20, 48, 20);
      x.quadraticCurveTo(76, 20, 78, 38);
      x.quadraticCurveTo(80, 56, 48, 76);
      x.fill();
      x.fillStyle = '#5f8f4e';
      [[48, 16, 13, 6], [34, 19, 10, 5], [62, 19, 10, 5], [48, 12, 4, 7]].forEach(([lx, ly, lw, lh]) => { x.beginPath(); x.ellipse(lx, ly, lw, lh, 0, 0, Math.PI * 2); x.fill(); });
      x.fillStyle = '#ffe9a8';
      [[36, 36], [48, 32], [60, 36], [30, 48], [42, 46], [54, 46], [66, 48], [36, 58], [48, 56], [60, 58], [42, 66], [54, 66]].forEach(([sx, sy]) => { x.beginPath(); x.ellipse(sx, sy, 1.8, 2.8, 0, 0, Math.PI * 2); x.fill(); });
      x.fillStyle = 'rgba(255,255,255,0.4)';
      x.beginPath(); x.ellipse(34, 34, 7, 12, -0.5, 0, Math.PI * 2); x.fill();
    } else if (id === 'chocolat') {
      const g = x.createLinearGradient(18, 20, 78, 76);
      g.addColorStop(0, '#7a4e2e'); g.addColorStop(1, '#3c2413');
      x.fillStyle = g; rr(18, 24, 60, 54, 9); x.fill();
      x.strokeStyle = 'rgba(0,0,0,0.4)'; x.lineWidth = 2.6;
      x.beginPath(); x.moveTo(48, 26); x.lineTo(48, 76); x.moveTo(20, 51); x.lineTo(76, 51); x.stroke();
      x.fillStyle = '#5a3a20';
      x.beginPath(); x.moveTo(26, 24); x.quadraticCurveTo(31, 44, 36, 24); x.fill();
      x.beginPath(); x.moveTo(58, 24); x.quadraticCurveTo(63, 42, 68, 24); x.fill();
      x.fillStyle = 'rgba(255,255,255,0.25)'; rr(21, 27, 24, 9, 4.5); x.fill();
    } else if (id === 'kinder-bueno') {
      const g = x.createLinearGradient(18, 24, 78, 72);
      g.addColorStop(0, '#b5783f'); g.addColorStop(1, '#7c4c22');
      x.fillStyle = g; rr(14, 32, 68, 40, 9); x.fill();
      x.strokeStyle = 'rgba(255,240,210,0.9)'; x.lineWidth = 3.6; x.lineCap = 'round';
      x.beginPath(); x.moveTo(20, 42); x.quadraticCurveTo(48, 56, 76, 42); x.stroke();
      x.beginPath(); x.moveTo(20, 58); x.quadraticCurveTo(48, 70, 76, 58); x.stroke();
      x.fillStyle = 'rgba(255,240,210,0.95)';
      [[32, 48], [56, 48], [44, 64]].forEach(([nx, ny]) => { x.beginPath(); x.ellipse(nx, ny, 4, 2.6, 0.4, 0, Math.PI * 2); x.fill(); });
    } else if (id === 'caramel') {
      const g = x.createLinearGradient(20, 22, 76, 78);
      g.addColorStop(0, '#e8b063'); g.addColorStop(1, '#b57a2a');
      x.fillStyle = g; rr(20, 26, 56, 50, 14); x.fill();
      x.strokeStyle = '#ffd98a'; x.lineWidth = 6; x.lineCap = 'round';
      x.beginPath();
      x.moveTo(34, 62);
      x.quadraticCurveTo(26, 44, 42, 38);
      x.quadraticCurveTo(62, 32, 64, 48);
      x.quadraticCurveTo(65, 58, 50, 55);
      x.stroke();
      x.fillStyle = 'rgba(255,255,255,0.35)'; x.beginPath(); x.ellipse(34, 34, 11, 6, -0.4, 0, Math.PI * 2); x.fill();
    } else if (id === 'pistache') {
      x.fillStyle = '#7a9a4d';
      x.beginPath(); x.ellipse(32, 48, 17, 25, -0.3, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#a9c47a';
      x.beginPath(); x.ellipse(32, 48, 11, 18, -0.3, 0, Math.PI * 2); x.fill();
      x.strokeStyle = '#5c7436'; x.lineWidth = 2.2;
      x.beginPath(); x.ellipse(32, 48, 11, 18, -0.3, 0, Math.PI * 2); x.stroke();
      x.fillStyle = '#8fb25f';
      x.beginPath(); x.ellipse(64, 44, 15, 21, 0.35, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#241a12';
      x.beginPath(); x.ellipse(65, 52, 9, 13, 0.35, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#cfe3a8';
      x.beginPath(); x.ellipse(64, 49, 6.5, 9, 0.35, 0, Math.PI * 2); x.fill();
    } else if (id === 'vanille') {
      x.lineCap = 'round';
      [[-0.45, '#4a2d18'], [0.35, '#3c2413']].forEach(([rot, col], i) => {
        x.save(); x.translate(48 + (i ? 7 : -7), 48); x.rotate(rot);
        x.fillStyle = col; rr(-34, -7, 68, 14, 7); x.fill();
        x.strokeStyle = 'rgba(255,235,190,0.35)'; x.lineWidth = 1.8;
        x.beginPath(); x.moveTo(-27, 0); x.lineTo(27, 0); x.stroke();
        x.restore();
      });
      x.fillStyle = 'rgba(255,240,200,0.9)';
      [[32, 36], [58, 40], [42, 60], [62, 56], [26, 50], [50, 28]].forEach(([sx, sy]) => { x.beginPath(); x.arc(sx, sy, 1.4, 0, Math.PI * 2); x.fill(); });
    } else {
      x.fillStyle = '#f2e2c4';
      x.beginPath(); x.moveTo(22, 74); x.lineTo(48, 20); x.lineTo(74, 74); x.closePath(); x.fill();
      x.fillStyle = '#e56a86'; rr(22, 58, 52, 9, 4); x.fill();
      x.fillStyle = '#6b4429'; rr(22, 67, 52, 8, 4); x.fill();
      x.fillStyle = '#f7e8c8'; x.beginPath(); x.moveTo(42, 24); x.lineTo(54, 24); x.lineTo(59, 42); x.lineTo(37, 42); x.closePath(); x.fill();
      x.fillStyle = '#d94f63'; x.beginPath(); x.ellipse(48, 22, 7, 5, 0, 0, Math.PI * 2); x.fill();
    }
    FLAVOR_THUMBS[id] = c.toDataURL('image/png');
    return FLAVOR_THUMBS[id];
  }

  function renderFlavorRows() {
    const rows = $('#flavor-rows');
    const labels = { 1: 'tier.1', 2: 'tier.2', 3: 'tier.3' };
    rows.innerHTML = Array.from({ length: state.tiers }, (_, tier) => `
      <div class="flavor-row">
        <p class="flavor-row-label"><span class="flavor-dot"></span>${t(labels[state.tiers])}${state.tiers > 1 ? ` — ${t('tier.word')} ${tier + 1}` : ''}</p>
        <div class="flavor-chips">
          ${FLAVORS.map((f) => `
            <button type="button" class="flavor-chip ${state.flavors[tier] === f.id ? 'active' : ''}" data-tier="${tier}" data-flavor="${f.id}">
              <img class="f-thumb" src="${flavorThumb(f.id)}" alt="" aria-hidden="true">${t('flavor.' + f.id)}
            </button>
          `).join('')}
        </div>
        ${state.flavors[tier] === 'autre' ? `<input type="text" class="flavor-other" data-tier="${tier}" placeholder="${t('flavor.otherPlaceholder')}" value="${state.flavorOther ? escapeHtml(state.flavorOther) : ''}">` : ''}
      </div>
    `).join('');
    rows.querySelectorAll('.flavor-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        const tier = Number(chip.dataset.tier);
        state.flavors[tier] = chip.dataset.flavor;
        renderPreview();
        renderFlavorRows();
        renderSummary();
        updateWaLink();
      });
    });
    rows.querySelectorAll('.flavor-other').forEach((input) => {
      input.addEventListener('input', () => {
        state.flavorOther = input.value;
        renderSummary();
        updateWaLink();
      });
    });
  }

  function escapeHtml(s) {
    return s.replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  function renderOccasions() {
    const select = $('#f-occasion');
    const prev = select.value;
    select.innerHTML = OCCASIONS.map((o) => `<option value="${o}">${t('occ.' + o)}</option>`).join('');
    if (prev && OCCASIONS.includes(prev)) select.value = prev;
    if (!select.dataset.bound) {
      select.dataset.bound = '1';
      ['change', 'input'].forEach((evt) => {
        ['f-occasion', 'f-servings', 'f-message', 'f-date', 'f-name'].forEach((id) => {
          document.getElementById(id).addEventListener(evt, () => {
            renderSummary();
            updateWaLink();
          });
        });
      });
    }
  }

  function flavorLabel(id, tier) {
    if (id === 'autre') {
      return state.flavorOther ? `${t('flavor.autre')} (${state.flavorOther})` : t('flavor.autre');
    }
    return t('flavor.' + id);
  }

  const TIER_PRICES = { 1: 55, 2: 130, 3: 200 };
  const TIER_PARTS = { 1: 12, 2: 38, 3: 55 };

  function estimatePrice() {
    let price = TIER_PRICES[state.tiers] || 55;
    const parts = parseInt($('#f-servings') && $('#f-servings').value, 10);
    if (parts && parts > (TIER_PARTS[state.tiers] || 12)) {
      price = Math.max(price, Math.ceil((parts * 2.4) / 5) * 5);
    }
    if (state.extra) price += 10;
    return price;
  }

  let lastPrice = 0;
  let priceRaf = 0;

  function updatePriceEstimate(force) {
    const pv = $('#pe-value');
    if (!pv) return;
    const price = estimatePrice();
    if (price === lastPrice && !force) return;
    lastPrice = price;
    const deposit = Math.round(price * 30) / 100;
    const balance = Math.round((price - deposit) * 100) / 100;
    cancelAnimationFrame(priceRaf);
    const to = { price, deposit, balance };
    /* Le compteur repart toujours de 1 € jusqu'au prix final */
    const from = { price: 1, deposit: 0, balance: 0 };
    const t0 = performance.now();
    const dur = 950;
    const fromWord = t('price.fromWord');
    const fmt = (n) => (Number.isInteger(n) ? `${n} €` : `${n.toFixed(2).replace('.', ',')} €`);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      pv.textContent = `${fromWord} ${fmt(price)}`;
      if (lb) lb.textContent = pv.textContent;
      $('#pe-deposit').textContent = fmt(deposit);
      $('#pe-balance').textContent = fmt(balance);
      const wa = $('#wero-amount');
      if (wa) wa.textContent = fmt(deposit);
      return;
    }
    const lb2 = $('#lb-price');
    [pv, lb2].forEach((el) => {
      if (!el) return;
      el.classList.remove('bump');
      void el.offsetWidth;
      el.classList.add('bump');
    });
    function frame(now) {
      const p = Math.min(1, (now - t0) / dur);
      const e = 1 - Math.pow(1 - p, 3);
      const vp = from.price + (to.price - from.price) * e;
      const vd = from.deposit + (to.deposit - from.deposit) * e;
      const vb = from.balance + (to.balance - from.balance) * e;
      const txt = `${fromWord} ${fmt(Math.round(vp))}`;
      pv.textContent = txt;
      if (lb2) lb2.textContent = txt;
      $('#pe-deposit').textContent = fmt(vd);
      $('#pe-balance').textContent = fmt(vb);
      const wam = $('#wero-amount');
      if (wam) wam.textContent = fmt(vd);
      if (p < 1) priceRaf = requestAnimationFrame(frame);
    }
    priceRaf = requestAnimationFrame(frame);
  }

  /* Rejoue le compteur quand le panneau de prix devient visible */
  (function () {
    const peEl = $('#price-estimate');
    if (!peEl || !('IntersectionObserver' in window)) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((en) => en.isIntersecting)) {
        io.disconnect();
        updatePriceEstimate(true);
      }
    }, { threshold: 0.35 });
    io.observe(peEl);
  })();

  function renderSummary() {
    const s = $('#summary');
    const modelLabel = state.model === null
      ? t('model.none')
      : state.model === 'custom'
        ? t('model.other')
        : `${t('model.word')} ${String(state.model + 1).padStart(2, '0')}`;
    const flavorsText = state.flavors
      .slice(0, state.tiers)
      .map((f, i) => state.tiers > 1 ? `${i + 1}: ${flavorLabel(f, i)}` : flavorLabel(f, i))
      .join(' · ');
    const rows = [
      ['model.label', modelLabel],
      ['tiers.label', t('tier.' + state.tiers)],
      ['flavors.label', flavorsText],
      ['occasion.label', t('occ.' + $('#f-occasion').value || 'autre')],
      ['servings.label', $('#f-servings').value ? $('#f-servings').value : '—'],
      ['message.label', $('#f-message').value ? `« ${$('#f-message').value} » (${t('place.' + state.placement)})` : '—'],
      ['date.label', $('#f-date').value ? $('#f-date').value : '—'],
      ['name.label', $('#f-name').value ? $('#f-name').value : '—'],
      ['photo.label', state.photo ? t('photo.yes') : t('photo.no')]
    ];
    s.innerHTML = rows.map(([k, v]) => `
      <div class="summary-row"><span class="summary-key">${t(k)}</span><span class="summary-val">${escapeHtml(String(v))}</span></div>
    `).join('');
    updatePriceEstimate();
  }

  function updateProgress() {
    let filled = 0;
    if (state.model !== null) filled++;
    filled++;
    filled++;
    if ($('#f-occasion').value || $('#f-message').value || $('#f-date').value) filled++;
    filled++;
    filled++;
    $('#config-progress').style.width = Math.min(100, (filled / 6) * 100) + '%';
  }

  function updateWaLink() {
    updateProgress();
    const modelLabel = state.model === null
      ? t('model.none')
      : state.model === 'custom'
        ? t('wa.custom')
        : `${t('model.word')} ${String(state.model + 1).padStart(2, '0')} (${t('wa.photoRef') || 'photo'} ${String(state.model + 1).padStart(2, '0')})`;
    const flavorsText = state.flavors
      .slice(0, state.tiers)
      .map((f, i) => state.tiers > 1 ? `${t('tier.word')} ${i + 1} : ${flavorLabel(f, i)}` : flavorLabel(f, i))
      .join(' · ');
    const lines = [
      t('wa.line1'),
      '',
      `🍰 ${t('wa.model')} : ${modelLabel}`,
      `🎓 ${t('wa.tiers')} : ${t('tier.' + state.tiers)}`,
      `🍓 ${t('wa.flavors')} : ${flavorsText}`
    ];
    const occasion = $('#f-occasion') ? $('#f-occasion').value : '';
    if (occasion) lines.push(`🎉 ${t('wa.occasion')} : ${t('occ.' + occasion)}`);
    if ($('#f-servings') && $('#f-servings').value) lines.push(`🍴 ${t('wa.servings')} : ${$('#f-servings').value}`);
    if ($('#f-message') && $('#f-message').value) lines.push(`✍️ ${t('wa.message')} : « ${$('#f-message').value} » (${t('place.' + state.placement)})`);
    if ($('#f-date') && $('#f-date').value) lines.push(`📅 ${t('wa.date')} : ${$('#f-date').value}`);
    const price = estimatePrice();
    const deposit = Math.round(price * 30) / 100;
    const fmtPrice = (n) => (Number.isInteger(n) ? `${n} €` : `${n.toFixed(2).replace('.', ',')} €`);
    lines.push(`💶 ${t('wa.price')} : ${fmtPrice(price)} · ${t('price.deposit')} : ${fmtPrice(deposit)}`);
    if (state.extra) lines.push(`🌿 ${t('wa.extra')} : +10 €`);
    if ($('#f-name') && $('#f-name').value) lines.push(`🙋 ${t('wa.name')} : ${$('#f-name').value}`);
    if (state.photo) lines.push('', t('wa.photo'));
    const calUrl = buildCalLink();
    if (calUrl) lines.push('', `🗓️ ${t('wa.calendar')} : ${calUrl}`);
    $('#wa-btn').href = `https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(lines.join('\n'))}`;
  }

  function buildCalLink() {
    const dateInput = $('#f-date');
    const date = dateInput && dateInput.value;
    if (!date) return null;
    const pad = (n) => String(n).padStart(2, '0');
    const d = new Date(date + 'T12:00:00');
    const next = new Date(d);
    next.setDate(next.getDate() + 1);
    const day = (x) => `${x.getFullYear()}${pad(x.getMonth() + 1)}${pad(x.getDate())}`;
    const occasion = $('#f-occasion') && $('#f-occasion').value ? t('occ.' + $('#f-occasion').value) : '';
    const name = $('#f-name') && $('#f-name').value ? ` — ${$('#f-name').value}` : '';
    const title = `🎂 Gâteau${name}${occasion ? ' · ' + occasion : ''}`;
    const flavorsText = state.flavors
      .slice(0, state.tiers)
      .map((f, i) => state.tiers > 1 ? `${i + 1}: ${flavorLabel(f, i)}` : flavorLabel(f, i))
      .join(' · ');
    const details = [
      `${t('tier.' + state.tiers)} · ${flavorsText}`,
      $('#f-message') && $('#f-message').value ? $('#f-message').value : '',
      `WhatsApp : +${WA_NUMBER}`
    ].filter(Boolean).join('\n');
    const params = new URLSearchParams({
      action: 'TEMPLATE',
      text: title,
      dates: `${day(d)}/${day(next)}`,
      details
    });
    return `https://calendar.google.com/calendar/render?${params.toString()}`;
  }

  function initPlacement() {
    $('#placement-picker').addEventListener('click', (e) => {
      const btn = e.target.closest('.flavor-chip');
      if (!btn) return;
      $$('#placement-picker .flavor-chip').forEach((c) => c.classList.remove('active'));
      btn.classList.add('active');
      state.placement = btn.dataset.placement;
      renderSummary();
      updateWaLink();
    });
  }

  function initPhoto() {
    const input = $('#f-photo');
    const preview = $('#photo-preview');
    const placeholder = $('#photo-placeholder');
    const removeBtn = $('#photo-remove');
    const drop = $('#photo-drop');

    input.addEventListener('change', () => {
      const file = input.files && input.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        preview.src = reader.result;
        preview.hidden = false;
        placeholder.hidden = true;
        removeBtn.hidden = false;
        state.photo = true;
        state.photoData = reader.result;
        renderSummary();
        updateWaLink();
      };
      reader.readAsDataURL(file);
    });

    removeBtn.addEventListener('click', (e) => {
      e.preventDefault();
      input.value = '';
      preview.hidden = true;
      preview.removeAttribute('src');
      placeholder.hidden = false;
      removeBtn.hidden = true;
      state.photo = false;
      state.photoData = null;
      renderSummary();
      updateWaLink();
    });

    ['dragover', 'dragleave', 'drop'].forEach((evt) => {
      drop.addEventListener(evt, (e) => {
        e.preventDefault();
        drop.classList.toggle('dragover', evt === 'dragover');
        if (evt === 'drop' && e.dataTransfer.files.length) {
          input.files = e.dataTransfer.files;
          input.dispatchEvent(new Event('change'));
        }
      });
    });
  }

  function updateContactWa() {
    const name = $('#c-name') ? $('#c-name').value.trim() : '';
    const message = $('#c-message') ? $('#c-message').value.trim() : '';
    const lines = [t('wa.line1'), '', `❓ ${t('cform.wa')} :`];
    if (message) lines.push(message);
    if (name) lines.push('', `🙋 ${t('wa.name')} : ${name}`);
    $('#c-wa-btn').href = `https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(lines.join('\n'))}`;
  }

  function initContactForm() {
    ['c-name', 'c-message'].forEach((id) => {
      ['change', 'input'].forEach((evt) => {
        document.getElementById(id).addEventListener(evt, updateContactWa);
      });
    });
    updateContactWa();
  }

  function currentModelLabel() {
    if (state.model === null) return t('model.none');
    if (state.model === 'custom') return t('model.other');
    return `${t('model.word')} ${String(state.model + 1).padStart(2, '0')}`;
  }

  function mixHex(hex, t) {
    const n = parseInt(hex.slice(1), 16);
    const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    const m = (v) => Math.round(v + (255 - v) * t);
    return `rgb(${m(r)},${m(g)},${m(b)})`;
  }

  function drawTier(ctx, o) {
    const { cx, y, w, h, c1, c2, flavorId, capCol, capH, dripSeed, label } = o;

    /* Corps : dégradé vertical de la saveur */
    const vg = ctx.createLinearGradient(0, y, 0, y + h);
    vg.addColorStop(0, c1);
    vg.addColorStop(1, c2);
    ctx.fillStyle = vg;
    roundRect(ctx, cx - w / 2, y, w, h, 9);
    ctx.fill();

    /* Ombrage cylindrique : bords sombres, centre lumineux */
    ctx.save();
    roundRect(ctx, cx - w / 2, y, w, h, 9);
    ctx.clip();
    const hg = ctx.createLinearGradient(cx - w / 2, 0, cx + w / 2, 0);
    hg.addColorStop(0, 'rgba(15,8,4,0.5)');
    hg.addColorStop(0.16, 'rgba(15,8,4,0)');
    hg.addColorStop(0.42, 'rgba(255,255,255,0.14)');
    hg.addColorStop(0.55, 'rgba(255,255,255,0.03)');
    hg.addColorStop(0.86, 'rgba(15,8,4,0.08)');
    hg.addColorStop(1, 'rgba(15,8,4,0.55)');
    ctx.fillStyle = hg;
    ctx.fillRect(cx - w / 2, y, w, h);
    drawFlavorDeco(ctx, flavorId, cx, y, w, h);
    ctx.restore();

    /* Glaçage : calotte claire + coulures arrondies sur le bord */
    ctx.fillStyle = capCol;
    ctx.beginPath();
    ctx.ellipse(cx, y + 7, w / 2 - 2, capH, 0, 0, Math.PI * 2);
    ctx.fill();
    const capG = ctx.createLinearGradient(0, y, 0, y + 16);
    capG.addColorStop(0, mixHex(c1, 0.4));
    capG.addColorStop(1, capCol);
    ctx.fillStyle = capG;
    const drips = 4 + (dripSeed % 2);
    for (let k = 0; k < drips; k++) {
      const dx = cx - w / 2 + 14 + (k + 0.5) * (w - 28) / drips;
      const dl = capH + 2 + ((k * 13 + dripSeed * 7) % 12);
      ctx.beginPath();
      ctx.ellipse(dx, y + 8 + dl / 2, 5.5, dl / 2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.beginPath();
    ctx.ellipse(cx - w * 0.18, y + 4, w * 0.12, 2.6, 0, 0, Math.PI * 2);
    ctx.fill();

    if (label) {
      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      ctx.font = '600 14px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.shadowColor = 'rgba(0,0,0,0.5)';
      ctx.shadowBlur = 4;
      ctx.fillText(label, cx, y + h / 2 + 12);
      ctx.shadowBlur = 0;
    }
  }

  function cakePreviewCanvas(recapLines) {
    const isRecap = Array.isArray(recapLines) && recapLines.length;
    const canvas = document.createElement('canvas');
    canvas.width = 520;
    canvas.height = 400;
    const ctx = canvas.getContext('2d');

    const bg = ctx.createRadialGradient(260, 130, 40, 260, 260, 420);
    bg.addColorStop(0, '#2a1a10');
    bg.addColorStop(0.55, '#15100b');
    bg.addColorStop(1, '#0b0b0d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 520, 400);

    const cx = isRecap ? 165 : 260;
    const plateY = 340;

    /* Halo doré derrière le gâteau + bokeh discret */
    const glow = ctx.createRadialGradient(cx, 210, 20, cx, 210, 240);
    glow.addColorStop(0, 'rgba(212,175,55,0.16)');
    glow.addColorStop(1, 'rgba(212,175,55,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 520, 400);
    ctx.save();
    for (let k = 0; k < 10; k++) {
      const bx = (k * 89 + 40) % 500 + 10;
      const by = 30 + ((k * 67) % 320);
      const br = 2 + (k % 3) * 2.2;
      ctx.globalAlpha = 0.10 + (k % 4) * 0.03;
      ctx.fillStyle = k % 3 === 0 ? '#f1d489' : '#e8c17a';
      ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    ctx.beginPath();
    ctx.ellipse(cx, plateY + 4, 225, 30, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(212,175,55,0.14)';
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx, plateY, 210, 26, 0, 0, Math.PI * 2);
    const plateGrad = ctx.createLinearGradient(cx - 210, plateY, cx + 210, plateY);
    plateGrad.addColorStop(0, '#4a4536');
    plateGrad.addColorStop(0.5, '#8a7a52');
    plateGrad.addColorStop(1, '#2a2620');
    ctx.fillStyle = plateGrad;
    ctx.fill();

    const widths = { 1: [264], 2: [264, 186], 3: [264, 180, 112] };
    const heights = { 1: [72], 2: [72, 62], 3: [72, 62, 52] };
    const gap = 5;
    const visible = widths[state.tiers];
    const tierHeights = heights[state.tiers];
    const ordered = state.flavors.slice(0, state.tiers).slice().reverse();

    let yOffset = 14;
    ordered.forEach((f, i) => {
      const flavor = FLAVORS.find((x) => x.id === f) || FLAVORS[0];
      const [c1, c2] = flavor.colors;
      const w = visible[i];
      const h = tierHeights[i];
      const y = plateY - yOffset - h;
      yOffset += h + gap;
      const capCol = mixHex(c1, 0.28);
      const capH = Math.max(6, h * 0.14);

      /* Ombre portée de l'étage supérieur sur celui du dessous */
      if (i > 0) {
        ctx.fillStyle = 'rgba(0,0,0,0.4)';
        ctx.beginPath();
        ctx.ellipse(cx, y + 3, w / 2 - 2, 7, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      drawTier(ctx, {
        cx, y, w, h,
        c1, c2,
        flavorId: flavor.id,
        capCol,
        capH,
        dripSeed: i,
        label: state.tiers > 1 ? `${t('tier.word')} ${state.tiers - i}` : ''
      });
    });

    /* Reflet doré sur le plateau */
    ctx.fillStyle = 'rgba(212,175,55,0.10)';
    ctx.beginPath();
    ctx.ellipse(cx, plateY + 16, 160, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = '34px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f1d489';
    ctx.shadowColor = 'rgba(212,175,55,0.8)';
    ctx.shadowBlur = 18;
    ctx.fillText('♥', cx, plateY - yOffset - 10);
    ctx.shadowBlur = 0;
    if ($('#f-message') && $('#f-message').value) {
      ctx.fillStyle = '#f5f0e4';
      ctx.font = 'italic 20px Georgia, serif';
      ctx.fillText(`« ${$('#f-message').value.slice(0, 34)} »`, cx, 38);
    }
    if (isRecap) {
      const bx = 344;
      let by = 70;
      ctx.textAlign = 'left';
      recapLines.forEach((line) => {
        ctx.fillStyle = '#d4af37';
        ctx.font = '600 11px Inter, sans-serif';
        ctx.fillText(line[0], bx, by);
        ctx.fillStyle = '#f5f0e4';
        ctx.font = '500 12px Inter, sans-serif';
        wrapText(ctx, String(line[1]), bx, by + 13, 152, 13);
        by += 13 + wrapCount(ctx, String(line[1]), 152, 13) * 13 + 10;
      });
    }
    ctx.fillStyle = '#a89f8a';
    ctx.font = '500 14px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Fabiola Cakes · Luxembourg', cx, 385);
    return canvas;
  }

  function drawCakePreview(recapLines) {
    return cakePreviewCanvas(recapLines).toDataURL('image/png');
  }

  function wrapText(ctx, text, x, y, maxW, lh) {
    const words = String(text).split(/\s+/);
    let line = '', yy = y;
    words.forEach((word) => {
      const test = line ? line + ' ' + word : word;
      if (ctx.measureText(test).width > maxW && line) {
        ctx.fillText(line, x, yy);
        line = word;
        yy += lh;
      } else line = test;
    });
    if (line) ctx.fillText(line, x, yy);
  }
  function wrapCount(ctx, text, maxW, lh) {
    const words = String(text).split(/\s+/);
    let line = '', n = 1;
    words.forEach((word) => {
      const test = line ? line + ' ' + word : word;
      if (ctx.measureText(test).width > maxW && line) { line = word; n++; }
      else line = test;
    });
    return n;
  }

  function drawFlavorDeco(ctx, id, cx, y, w, h) {
    const top = y + 6;
    ctx.save();
    if (id === 'vanille') {
      ctx.fillStyle = 'rgba(60,40,15,0.5)';
      for (let i = 0; i < 14; i++) {
        const sx = cx - w / 2 + 12 + ((i * 53) % (w - 24));
        const sy = top + 8 + ((i * 29) % (h - 24));
        ctx.beginPath(); ctx.ellipse(sx, sy, 1.6, 0.9, (i % 3) * 0.5, 0, Math.PI * 2); ctx.fill();
      }
    } else if (id === 'chocolat' || id === 'kinder-bueno') {
      ctx.fillStyle = id === 'chocolat' ? 'rgba(35,18,8,0.85)' : 'rgba(50,28,10,0.9)';
      for (let i = 0; i < 5; i++) {
        const dx = cx - w / 2 + 18 + i * (w - 36) / 4;
        const dl = 10 + ((i * 17) % 12);
        ctx.beginPath();
        ctx.moveTo(dx - 6, top);
        ctx.quadraticCurveTo(dx, top + dl + 6, dx + 6, top);
        ctx.fill();
      }
      if (id === 'kinder-bueno') {
        ctx.fillStyle = 'rgba(230,190,120,0.85)';
        for (let i = 0; i < 4; i++) {
          const sx = cx - w / 2 + 22 + ((i * 47) % (w - 44));
          const sy = top + 18 + ((i * 23) % (h - 34));
          roundRect(ctx, sx, sy, 9, 5, 2); ctx.fill();
        }
      }
    } else if (id === 'fraise') {
      for (let i = 0; i < 4; i++) {
        const sx = cx - w / 2 + 24 + i * (w - 48) / 3;
        ctx.fillStyle = '#d94f63';
        ctx.beginPath();
        ctx.moveTo(sx, top + 2);
        ctx.quadraticCurveTo(sx + 7, top + 8, sx, top + 16);
        ctx.quadraticCurveTo(sx - 7, top + 8, sx, top + 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        for (let s = 0; s < 3; s++) ctx.fillRect(sx - 2 + s * 2, top + 6 + (s % 2) * 4, 1, 1.6);
        ctx.fillStyle = '#5f8f4e';
        ctx.fillRect(sx - 3, top, 6, 2.4);
      }
    } else if (id === 'caramel') {
      ctx.strokeStyle = 'rgba(255,215,130,0.8)';
      ctx.lineWidth = 2.4;
      for (let i = 0; i < 3; i++) {
        const ly = top + 10 + i * 14;
        ctx.beginPath();
        ctx.moveTo(cx - w / 2 + 14, ly);
        for (let x2 = 0; x2 <= w - 28; x2 += 12) {
          ctx.quadraticCurveTo(cx - w / 2 + 14 + x2 + 6, ly + (i % 2 ? -4 : 4), cx - w / 2 + 14 + x2 + 12, ly);
        }
        ctx.stroke();
      }
    } else if (id === 'pistache') {
      ctx.fillStyle = 'rgba(90,120,55,0.9)';
      for (let i = 0; i < 12; i++) {
        const sx = cx - w / 2 + 12 + ((i * 41) % (w - 24));
        const sy = top + 6 + ((i * 31) % (h - 20));
        ctx.beginPath(); ctx.ellipse(sx, sy, 2.4, 1.6, (i % 4) * 0.4, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = '#7a9a4d';
      ctx.beginPath(); ctx.ellipse(cx, top + 8, 5, 3.2, 0.3, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(60,40,10,0.6)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(cx - 3, top + 6); ctx.quadraticCurveTo(cx, top + 10, cx + 3, top + 7); ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      for (let i = 0; i < 8; i++) {
        const sx = cx - w / 2 + 16 + ((i * 43) % (w - 32));
        const sy = top + 8 + ((i * 27) % (h - 24));
        ctx.beginPath(); ctx.arc(sx, sy, 1.8, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
  }

  function canvasJpegBytes(canvas, q) {
    const b64 = canvas.toDataURL('image/jpeg', q || 0.88).split(',')[1];
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  function canvasToPdfBlob(canvas) {
    const img = canvasJpegBytes(canvas, 0.9);
    const w = canvas.width, h = canvas.height;
    const pw = Math.round(w * 0.5), ph = Math.round(h * 0.5);
    const enc = (s) => { const b = []; for (let i = 0; i < s.length; i++) b.push(s.charCodeAt(i) & 0xff); return b; };
    const content = `q ${pw} 0 0 ${ph} 0 0 cm /Im0 Do Q`;
    const dicts = [
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`,
      `<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.length} >>`,
      `<< /Length ${content.length} >>\nstream\n${content}\nendstream`
    ];
    const imgBin = String.fromCharCode.apply(null, img);
    let pdf = '%PDF-1.4\n';
    const offsets = [];
    dicts.forEach((d, i) => {
      offsets.push(pdf.length);
      if (i === 3) {
        pdf += `${i + 1} 0 obj\n${d}\nstream\n${imgBin}\nendstream\nendobj\n`;
      } else {
        pdf += `${i + 1} 0 obj\n${d}\nendobj\n`;
      }
    });
    const xref = pdf.length;
    pdf += `xref\n0 ${dicts.length + 1}\n0000000000 65535 f \n`;
    offsets.forEach((off) => { pdf += String(off).padStart(10, '0') + ' 00000 n \n'; });
    pdf += `trailer\n<< /Size ${dicts.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
    return new Blob([new Uint8Array(enc(pdf))], { type: 'application/pdf' });
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function dataURLToBlob(dataURL) {
    const [meta, b64] = dataURL.split(',');
    const mime = meta.match(/data:([^;]+)/)[1];
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], { type: mime });
  }

  function dataURLToBase64(dataURL) {
    return Promise.resolve(dataURL.slice(dataURL.indexOf(',') + 1));
  }

  function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).slice(String(reader.result).indexOf(',') + 1));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  }

  function downscaleDataURL(dataURL, maxDim, quality) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        if (scale >= 1) { resolve(dataURL); return; }
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * scale);
        c.height = Math.round(img.height * scale);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => resolve(dataURL);
      img.src = dataURL;
    });
  }

  async function fetchModelBlob() {
    if (typeof state.model !== 'number') return null;
    try {
      const url = new URL(MODELS[state.model], location.href).href;
      const res = await fetch(url);
      if (!res.ok) return null;
      return await res.blob();
    } catch (err) {
      return null;
    }
  }

  function showToast(message) {
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = message;
    document.body.appendChild(toast);
    requestAnimationFrame(() => toast.classList.add('show'));
    setTimeout(() => {
      toast.classList.remove('show');
      setTimeout(() => toast.remove(), 400);
    }, 4000);
  }

  async function sendOrderEmail() {
    if (!ORDER_EMAIL || !W3F_ACCESS_KEY) return;
    try {
      const flavorsText = state.flavors
        .slice(0, state.tiers)
        .map((f, i) => state.tiers > 1 ? `${t('tier.word')} ${i + 1} : ${flavorLabel(f, i)}` : flavorLabel(f, i))
        .join(' · ');
      const occasion = $('#f-occasion').value;
      const res = await fetch('https://api.web3forms.com/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          access_key: W3F_ACCESS_KEY,
          subject: `🎂 Nouvelle commande gâteau — ${$('#f-name').value || occasion || 'client'}`,
          from_name: $('#f-name').value || 'Site Fabiola Cakes',
          modele: currentModelLabel(),
          etages: t('tier.' + state.tiers),
          saveurs: flavorsText,
          occasion: occasion ? t('occ.' + occasion) : '—',
          parts: $('#f-servings').value || '—',
          message_gateau: $('#f-message').value ? `« ${$('#f-message').value} » (${t('place.' + state.placement)})` : '—',
          date_souhaitee: $('#f-date').value || '—',
          photo_reference: state.photo ? 'Oui (jointe)' : 'Non',
          lien_modele: typeof state.model === 'number' ? new URL(MODELS[state.model], location.href).href : '',
          message: [
            `Client : ${$('#f-name').value || '—'}`,
            `Modèle : ${currentModelLabel()}`,
            `Étages : ${t('tier.' + state.tiers)}`,
            `Saveurs : ${flavorsText}`,
            `Occasion : ${occasion ? t('occ.' + occasion) : '—'}`,
            `Parts : ${$('#f-servings').value || '—'}`,
            `Message : ${$('#f-message').value ? `« ${$('#f-message').value} » (${t('place.' + state.placement)})` : '—'}`,
            `Date souhaitée : ${$('#f-date').value || '—'}`,
            `Photo de référence : ${state.photo ? 'oui, envoyée dans WhatsApp' : 'non'}`,
            `Déco extra (+10 €) : ${state.extra ? 'oui' : 'non'}`,
            typeof state.model === 'number' ? `Modèle (lien) : ${new URL(MODELS[state.model], location.href).href}` : '',
            buildCalLink() ? `Calendrier : ${buildCalLink()}` : ''
          ].filter(Boolean).join('\n')
        }),
        keepalive: true
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.message || `HTTP ${res.status}`);
      showToast(t('email.toast'));
    } catch (err) {
      showToast(t('email.toastFail'));
    }
  }

  $('#wa-btn').addEventListener('click', (e) => {
    if (!validateDate(false) || isDateFull($('#f-date') && $('#f-date').value)) {
      e.preventDefault();
      showToast(t('config.dateFullToast'));
      return;
    }
    sendOrderEmail();
    recordBooking();
  });

  $('#year').textContent = new Date().getFullYear();

  applyLang();
  initReveals();
  initModels();
  initTiers();
  renderOccasions();
  renderSummary();
  updateWaLink();
  initPlacement();
  initPhoto();
  initContactForm();

  (function initExtra() {
    const cb = $('#f-extra');
    if (!cb) return;
    cb.addEventListener('change', () => {
      state.extra = cb.checked;
      renderSummary();
      updatePriceEstimate(true);
      updateWaLink();
    });
  })();

  (function initBookings() {
    updateDateMin();
    const dateEl = $('#f-date');
    if (dateEl) dateEl.addEventListener('change', onDateChange);
    checkDateFull();
    if (!BOOKINGS_API) return;
    fetch(`${BOOKINGS_API}?nc=${Date.now()}`, { method: 'GET' })
      .then((r) => r.json())
      .then((d) => {
        state.booked = d && d.booked ? d.booked : {};
        validateDate(true);
        checkDateFull();
      })
      .catch(() => {});
  })();

  function isDateFull(date) {
    return !!date && (state.booked[date] || 0) >= MAX_CAKES_PER_DATE;
  }

  function checkDateFull() {
    const warn = $('#date-full');
    const btn = $('#wa-btn');
    if (!warn || !btn) return;
    const date = $('#f-date') && $('#f-date').value;
    if (isDateFull(date)) {
      warn.textContent = t('config.dateFull');
      warn.hidden = false;
      btn.classList.add('disabled');
    } else {
      warn.hidden = true;
      btn.classList.remove('disabled');
    }
  }

  function minDateStr() {
    const days = state.tiers >= 2 ? LEAD_DAYS_TIERS : LEAD_DAYS_SINGLE;
    const d = new Date();
    d.setDate(d.getDate() + days);
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  function fmtDateLong(iso) {
    try {
      return new Date(iso + 'T12:00:00').toLocaleDateString(state.lang, { day: 'numeric', month: 'long' });
    } catch (err) { return iso; }
  }

  function weekdayName(iso) {
    try {
      return new Date(iso + 'T12:00:00').toLocaleDateString(state.lang, { weekday: 'long' });
    } catch (err) { return iso; }
  }

  function updateDateMin() {
    const el = $('#f-date');
    if (el) el.min = minDateStr();
  }

  function fullDatesList() {
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    return Object.keys(state.booked)
      .filter((d) => (state.booked[d] || 0) >= MAX_CAKES_PER_DATE && new Date(d + 'T12:00:00') >= now)
      .sort()
      .slice(0, 4)
      .map(fmtDateLong);
  }

  function validateDate(clearInvalid) {
    const el = $('#f-date');
    const warn = $('#date-full');
    const slots = $('#date-slots');
    if (!el || !warn) return true;
    const v = el.value;
    warn.hidden = true;
    warn.textContent = '';
    if (slots) slots.hidden = true;
    if (!v) {
      const full = fullDatesList();
      if (full.length && slots) {
        slots.textContent = `${t('config.dateFullList')} ${full.join(', ')}`;
        slots.hidden = false;
      }
      return true;
    }
    const min = minDateStr();
    if (v < min) {
      if (clearInvalid) el.value = '';
      warn.textContent = t('config.dateTooSoon').replace('{min}', fmtDateLong(min));
      warn.hidden = false;
      return false;
    }
    if (CLOSED_WEEKDAYS.includes(new Date(v + 'T12:00:00').getDay())) {
      if (clearInvalid) el.value = '';
      warn.textContent = t('config.dateClosed').replace('{day}', weekdayName(v));
      warn.hidden = false;
      return false;
    }
    if (isDateFull(v)) {
      warn.textContent = t('config.dateFull');
      warn.hidden = false;
      return false;
    }
    if (slots) {
      const left = MAX_CAKES_PER_DATE - (state.booked[v] || 0);
      slots.textContent = `${t('config.dateSlots')} ${left}`;
      slots.hidden = false;
    }
    return true;
  }

  function onDateChange() {
    validateDate(true);
    checkDateFull();
  }

  function recordBooking() {
    if (!BOOKINGS_API) return;
    const date = $('#f-date') && $('#f-date').value;
    if (!date || isDateFull(date)) return;
    const sig = [
      date,
      currentModelLabel(),
      state.tiers,
      state.flavors.slice(0, state.tiers).join(','),
      $('#f-servings') && $('#f-servings').value,
      ($('#f-name') && $('#f-name').value) || ''
    ].join('|');
    if (state.lastBookingSig === sig) return;
    state.lastBookingSig = sig;
    const details = [
      currentModelLabel(),
      t('tier.' + state.tiers),
      $('#f-servings') && $('#f-servings').value ? $('#f-servings').value + ' parts' : ''
    ].filter(Boolean).join(' · ');
    state.booked[date] = (state.booked[date] || 0) + 1;
    checkDateFull();
    fetch(BOOKINGS_API, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ date, prenom: ($('#f-name') && $('#f-name').value) || '', details })
    }).catch(() => {});
  }

  (function initWero() {
    const copyBtn = $('#wero-copy');
    if (!copyBtn) return;
    copyBtn.addEventListener('click', async () => {
      const num = '+352691625058';
      try {
        await navigator.clipboard.writeText(num);
      } catch (err) {
        const ta = document.createElement('textarea');
        ta.value = num;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); } catch (err2) { /* ignoré */ }
        ta.remove();
      }
      const old = copyBtn.textContent;
      copyBtn.textContent = t('wero.copied');
      copyBtn.classList.add('copied');
      setTimeout(() => {
        copyBtn.textContent = old;
        copyBtn.classList.remove('copied');
      }, 1800);
    });
  })();
  window.FabiolaPreview = {
    canvas: cakePreviewCanvas,
    dataUrl: drawCakePreview,
    pdf: canvasToPdfBlob
  };
})();
