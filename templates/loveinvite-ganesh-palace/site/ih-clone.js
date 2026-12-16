/* InvitationHub clone runtime — our own vanilla JS for the 1:1 Ganesh Palace page clone (design 49).
   Everything here is our code: cover gate, scroll reveal, countdown + lotus reveal, gallery,
   wish carousel, RSVP form, gift wishes box, hero parallax, sound button visual state.
   No network fetches, no third-party code. */
(function () {
  'use strict';
  var root = document.getElementById('root');
  if (!root) return;
  var main = root.querySelector('main');
  var coverWrap = main ? main.children[0] : null; // fixed inset-0 z-[120] cover (first child of main)
  // asset base: '../assets/' in templates/<slug>/site/, 'assets/' in the customisation proof pages (window.__IH_ASSET_BASE)
  var ASSET_BASE = window.__IH_ASSET_BASE || '../assets/';
  var sections = function () { return [].slice.call(root.querySelectorAll('main section, main footer')); };

  /* ------------------------------------------------------------ scroll reveal */
  var revealEls = [];
  function initReveal() {
    var all = root.querySelectorAll('[style]');
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      if (coverWrap && coverWrap.contains(el)) continue;
      var s = el.getAttribute('style') || '';
      if (/(^|;)\s*opacity:\s*0\s*(;|$)/.test(s)) revealEls.push(el);
    }
    revealEls.forEach(function (el) {
      el.style.transition = 'opacity 0.8s cubic-bezier(0.22,1,0.36,1), transform 0.8s cubic-bezier(0.22,1,0.36,1)';
    });
  }
  var io = null;
  function revealOn(el) {
    var c = String(el.className || '');
    el.style.opacity = c.indexOf('opacity-95') >= 0 ? '0.95' : '1'; // story portrait settles at 0.95 (tailwind opacity-95, measured)
    el.style.transform = 'none';
    var imgs = el.querySelectorAll ? el.querySelectorAll('img') : [];
    for (var i = 0; i < imgs.length; i++) {
      var st = imgs[i].getAttribute('style') || '';
      if (st.indexOf('scale(') >= 0) {
        imgs[i].style.transition = 'transform 0.9s cubic-bezier(0.22,1,0.36,1)';
        imgs[i].style.transform = 'none';
      }
    }
  }
  function startRevealObserver() {
    if (!('IntersectionObserver' in window)) { revealEls.forEach(revealOn); return; }
    io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { revealOn(en.target); io.unobserve(en.target); }
      });
    }, { threshold: 0 }); // measured live 2026-12-16: reference reveals at first visible pixels (visibleFrac 0.0151, top 836/844)
    revealEls.forEach(function (el) { io.observe(el); });
    revealEls.forEach(function (el) {
      var r = el.getBoundingClientRect();
      if (r.top < window.innerHeight * 0.95 && r.bottom > 0) { revealOn(el); io.unobserve(el); }
    });
  }

  /* ------------------------------------------------------------ cover gate (measured: monogram/vignette fade ~0.8s, intro 6.37s, cover fade 1.2s, unlock ~7.5-8s) */
  var opened = false;
  function openCover() {
    if (opened) return;
    opened = true;
    var inner = coverWrap ? coverWrap.firstElementChild : null;
    if (inner) {
      var kids = [].slice.call(inner.children);
      var video = inner.querySelector('video');
      kids.forEach(function (k) {
        if (k === video || k.tagName === 'IMG') return;
        // vignette (z-10), tap plate (z-30), monogram (z-20) fade out on tap
        k.style.transition = 'opacity 0.8s ease';
        k.style.opacity = '0';
        if (k.getAttribute('role') === 'button') k.style.pointerEvents = 'none';
      });
    }
    var videoEl = inner ? inner.querySelector('video') : null;
    var finished = false;
    function finish() {
      if (finished) return;
      finished = true;
      if (coverWrap) {
        coverWrap.style.cssText += ';transition: opacity 1.2s cubic-bezier(0.22, 1, 0.36, 1) !important; opacity: 0 !important; pointer-events: none;';
      }
      setTimeout(function () {
        if (coverWrap && coverWrap.parentElement) coverWrap.parentElement.removeChild(coverWrap);
        document.documentElement.className = '';
        document.body.className = 'intro-done';
        startRevealObserver();
        var hv = root.querySelector('main section video');
        if (hv && hv.play) { try { hv.play(); } catch (e) {} }
        startCountdown();
        initLotus();
        initGallery();
        var sb = document.getElementById('ih-sound-btn');
        if (sb) { sb.classList.remove('is-muted', 'is-hidden'); sb.classList.add('is-visible', 'is-playing'); }
        var fv = root.querySelector('main footer video');
        if (fv && fv.play) { try { fv.play(); } catch (e) {} }
      }, 1300);
    }
    if (videoEl) {
      try { videoEl.muted = true; videoEl.currentTime = 0; var p = videoEl.play(); if (p && p.catch) p.catch(function () {}); } catch (e) {}
      videoEl.addEventListener('ended', finish);
      setTimeout(finish, 6100); // intro-faststart.mp4 is 6.367 s on the reference; cover fade starts at ~6.0 s
    } else {
      setTimeout(finish, 600);
    }
  }
  if (coverWrap) {
    var tapBtn = coverWrap.querySelector('[role="button"]');
    coverWrap.addEventListener('click', openCover);
    if (tapBtn) tapBtn.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openCover(); } });
  }

  /* ------------------------------------------------------------ countdown (12 Sep 2031, 19:00 IST) */
  var TARGET = new Date(window.__IH_TARGET || '2031-09-12T13:30:00.000Z').getTime();
  var cdCells = [];
  var cdTimer = null;
  function startCountdown() {
    if (cdTimer) return;
    cdCells = [].slice.call(root.querySelectorAll('div')).filter(function (d) { return (d.className || '').indexOf('min-w-[58px]') >= 0; });
    if (!cdCells.length) return;
    function tick() {
      var diff = Math.max(0, TARGET - Date.now());
      var s = Math.floor(diff / 1000);
      var v = [Math.floor(s / 86400), Math.floor((s % 86400) / 3600), Math.floor((s % 3600) / 60), s % 60];
      cdCells.forEach(function (c, i) { var sp = c.querySelector('span'); if (sp && v[i] !== undefined) sp.textContent = String(v[i]); });
    }
    tick();
    cdTimer = setInterval(tick, 1000);
  }

  /* ------------------------------------------------------------ lotus reveal (measured: pointer-events off at 0 ms, fade begins ~350 ms, ~1 s ease) */
  function initLotus() {
    var btn = [].slice.call(root.querySelectorAll('button')).filter(function (b) { return /REVEAL/i.test(b.textContent || ''); })[0];
    if (!btn) return;
    var ov = btn.parentElement ? btn.parentElement.querySelector('.bg-gradient-to-br') : null;
    if (!ov) return;
    btn.addEventListener('click', function () {
      ov.style.pointerEvents = 'none';
      ov.style.transition = 'opacity 1s ease';
      setTimeout(function () { ov.style.opacity = '0'; }, 350);
    });
  }

  /* ------------------------------------------------------------ gallery (5 slides, manual; no auto-advance observed on the reference in a 12 s window) */
  function initGallery() {
    var sec = sections()[5];
    var galImg = sec ? sec.querySelector('img[src*="gallery/"]') : null;
    if (!galImg) return;
    var slides = ['gallery/couple-1.png', 'gallery/couple-2.webp', 'gallery/couple-3.webp', 'gallery/couple-4.png', 'gallery/couple-5.png'].map(function (p) { return ASSET_BASE + p; });
    var gi = slides.indexOf(galImg.getAttribute('src'));
    if (gi < 0) gi = 3;
    var dots = [].slice.call(root.querySelectorAll('button[aria-label^="Go to slide"]'));
    function setSlide(i) {
      gi = ((i % slides.length) + slides.length) % slides.length;
      galImg.src = slides[gi];
      galImg.alt = 'Ishita and Arjun Couple Moment ' + (gi + 1);
      dots.forEach(function (d, k) {
        var on = k === gi;
        var dot = d.firstElementChild;
        if (dot) { dot.style.backgroundColor = on ? 'rgb(189, 160, 106)' : 'rgba(189, 160, 106, 0.25)'; dot.style.transform = on ? 'scale(1.3)' : 'none'; }
        var ring = d.querySelector('.absolute.inset-0');
        if (on && !ring) { ring = document.createElement('div'); ring.className = 'absolute inset-0 rounded-full border border-[#bda06a]/40 scale-150'; ring.style.transform = 'none'; ring.style.transformOrigin = '50% 50% 0px'; d.appendChild(ring); }
        if (!on && ring) ring.remove();
      });
    }
    var prev = root.querySelector('button[aria-label="Previous image"]');
    var next = root.querySelector('button[aria-label="Next image"]');
    if (prev) prev.addEventListener('click', function () { setSlide(gi - 1); });
    if (next) next.addEventListener('click', function () { setSlide(gi + 1); });
    dots.forEach(function (d, k) { d.addEventListener('click', function () { setSlide(k); }); });
    setSlide(gi);
    window.__ihGallerySet = function (i) { setSlide(i); };
  }

  /* ------------------------------------------------------------ wishes carousel (3 items, 300% track) */
  /* measured live 2026-12-16: load state item 1 (transform none, dot 1); auto-advance every 5.0 s (changes at
     1.29/6.42/11.31/16.36/21.46 s); Next/Prev wrap mod 3 and restart the timer; slide motion ~0.8 s ease-in-out;
     transform none at item 1, translateX(-33.3333%) at item 2, translateX(-66.6667%) at item 3. */
  function initWishes() {
    var track = [].slice.call(root.querySelectorAll('div')).filter(function (d) { return (d.getAttribute('style') || '').indexOf('width: 300%') >= 0; })[0];
    if (!track) return;
    var items = track.children.length || 3;
    var prevW = root.querySelector('button[aria-label="Previous wish"]');
    var nextW = root.querySelector('button[aria-label="Next wish"]');
    if (!prevW || !nextW) return;
    var row = prevW.parentElement;
    var dotsWrap = row ? row.children[1] : null;
    var dots = dotsWrap ? [].slice.call(dotsWrap.children) : [];
    var wi = 0; // reference load state: first wish (captured DOM snapshot held a mid-transition frame)
    function paint() {
      dots.forEach(function (d, k) {
        d.className = k === wi
          ? 'h-1.5 rounded-full cursor-pointer transition-all duration-300 bg-[#bda06a] w-3.5'
          : 'h-1.5 rounded-full cursor-pointer transition-all duration-300 bg-[#d2dfd8] w-1.5';
      });
    }
    function apply(animate) {
      track.style.transition = animate ? 'transform 0.8s ease-in-out' : 'none';
      track.style.transform = wi === 0 ? 'none' : 'translateX(' + (-(wi * 100 / items)).toFixed(4) + '%)';
      paint();
    }
    var auto = null;
    function restartAuto() {
      if (auto) clearInterval(auto);
      auto = setInterval(function () { wi = (wi + 1) % items; apply(true); }, 5000);
    }
    function setWish(i) {
      wi = ((i % items) + items) % items;
      apply(true);
      restartAuto();
    }
    prevW.addEventListener('click', function () { setWish(wi - 1); });
    nextW.addEventListener('click', function () { setWish(wi + 1); });
    dots.forEach(function (d, k) { d.addEventListener('click', function () { setWish(k); }); });
    apply(false); // clear the captured mid-transition transform; live load state is item 1 / transform none
    restartAuto();
    window.__ihWishesSet = function (i) { if (auto) { clearInterval(auto); auto = null; } wi = ((i % items) + items) % items; apply(false); };
  }

  /* ------------------------------------------------------------ RSVP form (WhatsApp submit, no reference phone number) */
  function initRsvp() {
    var form = root.querySelector('#rsvp form');
    if (!form) return;
    var inputs = form.querySelectorAll('input');
    var ta = form.querySelector('textarea');
    var attBtns = [].slice.call(form.querySelectorAll('button[type="button"]')).filter(function (b) { return /Accepts|Declines/i.test(b.textContent || ''); });
    var attending = true;
    var ON = 'py-3.5 px-2 rounded-2xl text-[10px] font-bold uppercase tracking-widest transition-all duration-300 border flex flex-col items-center justify-center gap-1 cursor-pointer bg-gradient-to-br from-[#2f3e36] to-[#1a2520] text-white border-[#2f3e36] shadow-md shadow-[#2f3e36]/15 scale-[1.02]';
    var OFF = 'py-3.5 px-2 rounded-2xl text-[10px] font-bold uppercase tracking-widest transition-all duration-300 border flex flex-col items-center justify-center gap-1 cursor-pointer bg-white/80 text-[#2f3e36] border-[#d2dfd8] hover:border-[#bda06a]/50';
    function paintAtt() {
      attBtns.forEach(function (b, i) { b.className = (i === 0) === attending ? ON : OFF; });
    }
    attBtns.forEach(function (b, i) { b.addEventListener('click', function () { attending = i === 0; paintAtt(); }); });
    paintAtt();
    // guests counter
    var countSpan = null, minus = null, plus = null;
    var allBtns = [].slice.call(form.querySelectorAll('button[type="button"]'));
    minus = allBtns.filter(function (b) { return (b.textContent || '').trim() === '-'; })[0];
    plus = allBtns.filter(function (b) { return (b.textContent || '').trim() === '+'; })[0];
    if (minus && plus) countSpan = minus.parentElement.querySelector('span.font-serif');
    var guests = 1;
    function paintGuests() {
      if (countSpan) countSpan.textContent = guests + (guests === 1 ? ' Guest' : ' Guests');
      if (minus) minus.disabled = guests <= 1;
    }
    if (minus) minus.addEventListener('click', function () { if (guests > 1) { guests--; paintGuests(); } });
    if (plus) plus.addEventListener('click', function () { if (guests < 10) { guests++; paintGuests(); } });
    paintGuests();
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var name = inputs[0] ? inputs[0].value.trim() : '';
      var phone = inputs[1] ? inputs[1].value.trim() : '';
      var msg = ta ? ta.value.trim() : '';
      if (!name) { if (inputs[0]) inputs[0].focus(); return; }
      var text = 'Hi Ishita & Arjun! ' + (attending ? "I'll be there to celebrate with you!" : "I'm sorry, I won't be able to make it.") +
        '\n\nGuest Name: ' + name + (phone ? '\nContact: ' + phone : '') +
        '\nGuests: ' + guests + (msg ? '\n\n' + msg : '');
      window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener');
    });
  }

  /* ------------------------------------------------------------ gift wishes box */
  function initGift() {
    var sec = sections()[7];
    if (!sec) return;
    var closed = null;
    var cands = sec.querySelectorAll('[role="button"]');
    for (var i = 0; i < cands.length; i++) if (/tap to open/i.test(cands[i].textContent || '')) { closed = cands[i]; break; }
    var tpl = document.getElementById('ih-gift-open');
    if (!closed || !tpl) return;
    function openBox() {
      var node = tpl.content.firstElementChild.cloneNode(true);
      node.style.opacity = '1'; node.style.transform = 'none';
      closed.replaceWith(node);
      var closeBtn = [].slice.call(node.querySelectorAll('button')).filter(function (b) { return /close box/i.test(b.textContent || ''); })[0];
      if (closeBtn) closeBtn.addEventListener('click', function () { node.replaceWith(closed); });
    }
    closed.addEventListener('click', openBox);
    closed.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openBox(); } });
  }

  initReveal();
  initWishes(); // reference runs its carousel timer from page load (measured 2026-12-16: it cycles off-screen before unlock)
  initRsvp();
  initGift();
  var sb0 = document.getElementById('ih-sound-btn');
  if (sb0) sb0.addEventListener('click', function () {
    if (sb0.classList.contains('is-playing')) { sb0.classList.remove('is-playing'); sb0.classList.add('is-muted'); }
    else { sb0.classList.add('is-playing'); sb0.classList.remove('is-muted'); }
  });
  // hero content scroll parallax (reference: translateY(-50px) clamped)
  var heroInner = root.querySelector('main section div[class*="z-20"][class*="min-h-[100vh]"]');
  if (heroInner) {
    var onScroll = function () { heroInner.style.transform = 'translateY(' + (-Math.min(50, Math.max(0, window.scrollY) * 0.05)).toFixed(1) + 'px)'; };
    window.addEventListener('scroll', onScroll, { passive: true });
  }
})();
