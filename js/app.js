(function () {
  'use strict';

  const WA_NUMBER = '352691625058';
  const ORDER_EMAIL = 'fabitaho@hotmail.com';
  const state = {
    lang: localStorage.getItem('lang') || 'fr',
    model: null,
    tiers: 1,
    flavors: ['vanille'],
    flavorOther: '',
    placement: 'top',
    photo: false,
    photoData: null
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
    });
    renderPreview();
  }

  function renderPreview() {
    const preview = $('#cake-preview');
    const widths = { 1: [130], 2: [130, 105], 3: [130, 105, 82] };
    const visible = widths[state.tiers];
    const ordered = state.flavors.slice(0, state.tiers).slice().reverse();
    preview.innerHTML = ordered.map((f, i) => {
      const flavor = FLAVORS.find((x) => x.id === f) || FLAVORS[0];
      const [c1, c2] = flavor.colors;
      const w = visible[i];
      return `<div class="preview-layer" style="width:${w}px;background:linear-gradient(180deg,${c1},${c2})"></div>`;
    }).join('');
    $('#preview-hint').textContent = t('preview.hintPicked');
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
              <span class="f-dot" style="background:linear-gradient(180deg,${f.colors[0]},${f.colors[1]})"></span>${t('flavor.' + f.id)}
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
    if ($('#f-name') && $('#f-name').value) lines.push(`🙋 ${t('wa.name')} : ${$('#f-name').value}`);
    if (state.photo) lines.push('', t('wa.photo'));
    $('#wa-btn').href = `https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(lines.join('\n'))}`;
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

  function drawCakePreview() {
    const scale = 2;
    const canvas = document.createElement('canvas');
    canvas.width = 520;
    canvas.height = 400;
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);
    ctx.fillStyle = '#0b0b0d';
    ctx.fillRect(0, 0, 520, 400);
    const cx = 260;
    const plateY = 340;
    ctx.beginPath();
    ctx.ellipse(cx, plateY, 210, 26, 0, 0, Math.PI * 2);
    const plateGrad = ctx.createLinearGradient(cx - 210, plateY, cx + 210, plateY);
    plateGrad.addColorStop(0, '#3a3a42');
    plateGrad.addColorStop(1, '#17171d');
    ctx.fillStyle = plateGrad;
    ctx.fill();
    const widths = { 1: [240], 2: [240, 195], 3: [240, 195, 150] };
    const layerH = 62;
    const gap = 6;
    const visible = widths[state.tiers];
    const ordered = state.flavors.slice(0, state.tiers).slice().reverse();
    ordered.forEach((f, i) => {
      const flavor = FLAVORS.find((x) => x.id === f) || FLAVORS[0];
      const [c1, c2] = flavor.colors;
      const w = visible[i];
      const y = plateY - 14 - (i + 1) * layerH - i * gap;
      const grad = ctx.createLinearGradient(cx - w / 2, y, cx - w / 2, y + layerH);
      grad.addColorStop(0, c1);
      grad.addColorStop(1, c2);
      ctx.fillStyle = grad;
      roundRect(ctx, cx - w / 2, y, w, layerH, 12);
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fillRect(cx - w / 2, y + layerH - 10, w, 10);
      if (state.tiers > 1) {
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.font = '600 15px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`${t('tier.word')} ${state.tiers - i}`, cx, y + layerH / 2 + 5);
      }
    });
    ctx.font = '34px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f1d489';
    ctx.shadowColor = 'rgba(212,175,55,0.8)';
    ctx.shadowBlur = 18;
    ctx.fillText('♥', cx, plateY - 14 - state.tiers * layerH - (state.tiers - 1) * gap - 12);
    ctx.shadowBlur = 0;
    if ($('#f-message').value) {
      ctx.fillStyle = '#f5f0e4';
      ctx.font = 'italic 20px Georgia, serif';
      ctx.fillText(`« ${$('#f-message').value.slice(0, 34)} »`, cx, 38);
    }
    ctx.fillStyle = '#a89f8a';
    ctx.font = '500 14px Inter, sans-serif';
    ctx.fillText('Fabiola Lleshi · Luxembourg', cx, 385);
    return canvas.toDataURL('image/png');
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
    if (!ORDER_EMAIL) return;
    try {
      const flavorsText = state.flavors
        .slice(0, state.tiers)
        .map((f, i) => state.tiers > 1 ? `${t('tier.word')} ${i + 1} : ${flavorLabel(f, i)}` : flavorLabel(f, i))
        .join(' · ');
      const occasion = $('#f-occasion').value;
      const form = new FormData();
      form.append('from_name', $('#f-name').value || '—');
      form.append('modele', currentModelLabel());
      form.append('etages', t('tier.' + state.tiers));
      form.append('saveurs', flavorsText);
      form.append('occasion', occasion ? t('occ.' + occasion) : '—');
      form.append('parts', $('#f-servings').value || '—');
      form.append('message_gateau', $('#f-message').value ? `« ${$('#f-message').value} » (${t('place.' + state.placement)})` : '—');
      form.append('date_souhaitee', $('#f-date').value || '—');
      form.append('photo_reference', state.photo ? 'Oui (jointe)' : 'Non');
      if (typeof state.model === 'number') {
        form.append('lien_modele', new URL(MODELS[state.model], location.href).href);
      }
      form.append('_subject', `🎂 Nouvelle commande gâteau — ${$('#f-name').value || occasion || 'client'}`);
      form.append('_template', 'table');
      form.append('_captcha', 'false');
      form.append('apercu_gateau.png', dataURLToBlob(drawCakePreview()), 'apercu-gateau.png');
      const modelBlob = await fetchModelBlob();
      if (modelBlob) form.append('modele_photo.jpg', modelBlob, 'modele.jpg');
      if (state.photoData) form.append('photo_client.jpg', dataURLToBlob(state.photoData), 'photo-reference.jpg');
      await fetch(`https://formsubmit.co/ajax/${ORDER_EMAIL}`, {
        method: 'POST',
        body: form,
        keepalive: true
      });
      showToast(t('email.toast'));
    } catch (err) {
      showToast(t('email.toastFail'));
    }
  }

  $('#wa-btn').addEventListener('click', () => {
    sendOrderEmail();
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
})();
