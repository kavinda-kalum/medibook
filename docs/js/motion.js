/* MediBook – motion: page transitions, scroll reveal, photo pop-up, number count-up. */
(() => {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- 1. Page transitions ----------
     Chrome/Edge animate between pages natively (see @view-transition in motion.css).
     Other browsers get a short fade-out before leaving and a fade-in on arrival. */
  const nativePageTransitions = 'onpagereveal' in window;
  if (!nativePageTransitions && !reduce) {
    document.documentElement.classList.add('mb-fallback');
    document.addEventListener('click', e => {
      const a = e.target.closest('a[href]');
      if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target === '_blank') return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || url.pathname === location.pathname) return; // same page / hash links: no fade
      e.preventDefault();
      document.documentElement.classList.add('mb-leaving');
      setTimeout(() => { location.href = url.href; }, 150);
    });
    window.addEventListener('pageshow', () => document.documentElement.classList.remove('mb-leaving'));
  }

  /* ---------- 2. Scroll reveal (public website) ---------- */
  const REVEAL = '.section-head, .services .service, .doctor-grid .doctor-card, .features .feature, .stats-band .container > div, .highlights .highlight, .about-grid > *, .book-grid > *, #result > .card, .page-banner h1, .page-banner p';
  const io = !reduce && 'IntersectionObserver' in window
    ? new IntersectionObserver(entries => entries.forEach(en => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } }), { threshold: 0.12, rootMargin: '0px 0px -40px 0px' })
    : null;

  function prepareReveal(root) {
    if (!io) return;
    root.querySelectorAll(REVEAL).forEach(el => {
      if (el.classList.contains('reveal') || el.closest('#view')) return;
      const siblings = [...el.parentElement.children].filter(c => c.matches(REVEAL));
      el.style.setProperty('--i', Math.min(siblings.indexOf(el), 6)); // stagger, capped so the last item isn't late
      el.classList.add('reveal');
      io.observe(el);
    });
  }

  /* ---------- 3. Photo pop-up (lightbox) ---------- */
  const ZOOM = '.doctor-card .photo, .about-grid img, .auth-hero img, #profile .photo, img.avatar, .banner img, [data-zoom]';
  function imageOf(el) {
    if (el.tagName === 'IMG') return el.currentSrc || el.src;
    const m = getComputedStyle(el).backgroundImage.match(/url\(["']?(.*?)["']?\)/);
    return m ? m[1] : '';
  }
  function captionOf(el) {
    const card = el.closest('.doctor-card, #profile');
    const name = card?.querySelector('h3, h4')?.textContent;
    return name || el.getAttribute('alt') || el.dataset.caption || '';
  }
  function openLightbox(src, caption, opener) {
    const box = document.createElement('div');
    box.className = 'mb-lightbox';
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', caption || 'Photo');
    box.innerHTML = `<button class="mb-close" aria-label="Close photo">&times;</button><figure><img alt=""><figcaption></figcaption></figure>`;
    box.querySelector('img').src = src;
    box.querySelector('img').alt = caption;
    const cap = box.querySelector('figcaption');
    if (caption) cap.textContent = caption; else cap.remove();
    const close = () => {
      if (box.classList.contains('closing')) return;
      box.classList.add('closing');
      document.removeEventListener('keydown', onKey);
      setTimeout(() => { box.remove(); opener?.focus?.(); }, 150);
    };
    const onKey = e => { if (e.key === 'Escape') close(); };
    box.addEventListener('click', close);
    document.addEventListener('keydown', onKey);
    document.body.appendChild(box);
    box.querySelector('.mb-close').focus();
  }
  document.addEventListener('click', e => {
    const el = e.target.closest(ZOOM);
    if (!el || e.target.closest('a, button') && !e.target.closest('[data-zoom]')) return;
    const src = imageOf(el);
    if (!src) return;
    e.preventDefault();
    openLightbox(src, captionOf(el), el);
  });
  function markZoomable(root) {
    root.querySelectorAll(ZOOM).forEach(el => {
      if (el.dataset.zoomReady || !imageOf(el)) return;
      el.dataset.zoomReady = '1';
      el.style.cursor = 'zoom-in';
      if (!el.hasAttribute('tabindex') && el.tagName !== 'IMG') el.setAttribute('tabindex', '0');
      el.setAttribute('title', 'Click to enlarge');
      el.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); openLightbox(imageOf(el), captionOf(el), el); } });
    });
  }

  /* ---------- 4. Numbers count up when they appear ---------- */
  const countIO = !reduce && 'IntersectionObserver' in window ? new IntersectionObserver(entries => entries.forEach(en => {
    if (!en.isIntersecting) return;
    countIO.unobserve(en.target);
    const el = en.target, m = el.textContent.trim().match(/^([\d,]+)(.*)$/);
    if (!m) return;
    const target = Number(m[1].replace(/,/g, '')), suffix = m[2], start = performance.now(), dur = 900;
    if (!target) return;
    const step = now => {
      const p = Math.min(1, (now - start) / dur), eased = 1 - Math.pow(1 - p, 3);
      el.textContent = Math.round(target * eased).toLocaleString('en-US') + suffix;
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }), { threshold: 0.4 }) : null;
  function prepareCounters(root) {
    if (!countIO) return;
    root.querySelectorAll('.stats-band b, .stat b').forEach(el => {
      if (el.dataset.counted) return;
      el.dataset.counted = '1';
      countIO.observe(el);
    });
  }

  /* ---------- Run now and whenever new content is added (doctor lists, dashboards) ---------- */
  const scan = root => { prepareReveal(root); markZoomable(root); prepareCounters(root); };
  const start = () => {
    scan(document);
    let queued = false;
    new MutationObserver(() => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => { queued = false; scan(document); });
    }).observe(document.body, { childList: true, subtree: true });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
