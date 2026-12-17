(function () {
  'use strict';

  const state = {
    lang: localStorage.getItem('lang') || 'fr'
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
    $$('.lang-btn').forEach((btn) => btn.classList.toggle('lang-active', btn.dataset.lang === state.lang));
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
      const appearing = entries.filter((e) => e.isIntersecting);
      appearing.forEach((e, k) => {
        e.target.style.transitionDelay = `${Math.min(k * 60, 420)}ms`;
        e.target.classList.add('in');
        revealObserver.unobserve(e.target);
        e.target.addEventListener('transitionend', () => {
          e.target.style.transitionDelay = '';
        }, { once: true });
      });
    },
    { threshold: 0.12 }
  );

  function initGallery() {
    const grid = $('#gallery-grid');
    grid.innerHTML = PHOTOS.map((thumb, i) => `
      <div class="gallery-item reveal" data-i="${i}" role="button" tabindex="0" aria-label="Photo ${i + 1}">
        <img src="${thumb}" alt="Gâteau ${i + 1}" loading="lazy" decoding="async">
      </div>
    `).join('');
    grid.addEventListener('click', (e) => {
      const item = e.target.closest('.gallery-item');
      if (item) openLightbox(Number(item.dataset.i));
    });
    grid.addEventListener('keydown', (e) => {
      const item = e.target.closest('.gallery-item');
      if (item && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        openLightbox(Number(item.dataset.i));
      }
    });
    $$('.reveal').forEach((el) => revealObserver.observe(el));
    $$('.gallery-item img').forEach((img) => {
      const show = () => img.classList.add('img-in');
      if (img.complete && img.naturalWidth) show();
      else img.addEventListener('load', show, { once: true });
    });
  }

  let lbIndex = 0;

  function openLightbox(i) {
    lbIndex = i;
    $('#lb-img').src = PHOTOS_FULL[i];
    $('#lightbox').hidden = false;
    document.body.style.overflow = 'hidden';
  }

  function closeLightbox() {
    $('#lightbox').hidden = true;
    document.body.style.overflow = '';
  }

  function lbMove(dir) {
    lbIndex = (lbIndex + dir + PHOTOS.length) % PHOTOS.length;
    const img = $('#lb-img');
    img.style.animation = 'none';
    img.src = PHOTOS_FULL[lbIndex];
    void img.offsetWidth;
    img.style.animation = '';
  }

  $('#lb-close').addEventListener('click', closeLightbox);
  $('#lb-prev').addEventListener('click', () => lbMove(-1));
  $('#lb-next').addEventListener('click', () => lbMove(1));
  $('#lightbox').addEventListener('click', (e) => {
    if (e.target === $('#lightbox')) closeLightbox();
  });
  document.addEventListener('keydown', (e) => {
    if ($('#lightbox').hidden) return;
    if (e.key === 'Escape') closeLightbox();
    if (e.key === 'ArrowLeft') lbMove(-1);
    if (e.key === 'ArrowRight') lbMove(1);
  });

  let touchX = null;
  $('#lightbox').addEventListener('touchstart', (e) => {
    touchX = e.touches[0].clientX;
  }, { passive: true });
  $('#lightbox').addEventListener('touchend', (e) => {
    if (touchX === null) return;
    const dx = e.changedTouches[0].clientX - touchX;
    if (Math.abs(dx) > 50) lbMove(dx < 0 ? 1 : -1);
    touchX = null;
  }, { passive: true });

  $('#year').textContent = new Date().getFullYear();

  applyLang();
  initGallery();
})();
