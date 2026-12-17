/* InvitationHub clone runtime — our own vanilla JS for the 1:1 The Leela Gates page clone (design 48).
   Everything here is our code: cover gate, scroll reveal, countdown, scratch card, gallery,
   blessings carousel, RSVP form, .ics download, gift wishes box. No network, no third-party code. */
(function () {
  'use strict';
  var root = document.getElementById('root');
  if (!root) return;
  var main = root.querySelector('main');
  var coverWrap = main ? main.children[0] : null; // fixed inset-0 z-[120] cover (first child of main in the captured DOM)
  // asset base: '../assets/' in templates/<slug>/site/, 'assets/' in the customisation proof pages (window.__IH_ASSET_BASE)
  var ASSET_BASE = window.__IH_ASSET_BASE || '../assets/';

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
    var op = '1';
    if (c.indexOf('left-[-150px]') >= 0) op = '0.9';      // story portrait settles at 0.9 (measured)
    if (c.indexOf('bottom-[-48px]') >= 0) op = '0.95';    // registry corner couple settles at 0.95 (measured)
    el.style.opacity = op;
    el.style.transform = 'none';
    // entrance images inside (e.g. story portrait img starts at scale(1.1)) settle to transform none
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
    }, { threshold: 0 }); // measured live 2026-12-16: reference reveals at first visible pixels (visibleFrac 0.0067, top 840/844)
    revealEls.forEach(function (el) { io.observe(el); });
    // reveal anything already in the viewport right after unlock
    revealEls.forEach(function (el) {
      var r = el.getBoundingClientRect();
      if (r.top < window.innerHeight * 0.95 && r.bottom > 0) { revealOn(el); io.unobserve(el); }
    });
  }

  /* ------------------------------------------------------------ cover gate */
  var opened = false;
  function openCover() {
    if (opened) return;
    opened = true;
    var video = coverWrap ? coverWrap.querySelector('video') : null;
    if (coverWrap) {
      // reference behaviour: gate image, monogram and vignette disappear on tap, intro video plays
      coverWrap.querySelectorAll('img').forEach(function (n) { n.remove(); });
      var mono = coverWrap.querySelector('.z-20');
      if (mono) mono.remove();
      var vig = coverWrap.querySelector('.z-10');
      if (vig) vig.style.opacity = '0';
    }
    var finished = false;
    function finish() {
      if (finished) return; finished = true;
      if (coverWrap) {
        coverWrap.style.transition = 'opacity 1s ease';
        coverWrap.style.opacity = '0';
      }
      setTimeout(function () {
        if (coverWrap) coverWrap.style.display = 'none';
        document.documentElement.classList.remove('is-locked');
        document.body.classList.remove('is-locked');
        startRevealObserver();
        var hv = root.querySelector('main section video');
        if (hv && hv.play) { try { hv.play(); } catch (e) {} }
        startCountdown();
        initScratch();
        initGallery();
        var sb = document.getElementById('ih-sound-btn');
        if (sb) { sb.classList.remove('is-hidden'); sb.classList.add('is-visible', 'is-playing'); }
      }, 1000);
    }
    if (video) {
      try { video.currentTime = 0; video.muted = true; var p = video.play(); if (p && p.catch) p.catch(function () {}); } catch (e) {}
      video.addEventListener('ended', finish);
      var dur = (video.duration && isFinite(video.duration)) ? video.duration : 6.2;
      setTimeout(finish, Math.round(dur * 1000) + 400);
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

  /* ------------------------------------------------------------ scratch card */
  function initScratch() {
    var canvases = root.querySelectorAll('canvas');
    if (canvases.length < 2) return;
    var c1 = canvases[0], c2 = canvases[1];
    var ctx = c1.getContext('2d');
    var w = c1.width, h = c1.height;
    var g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#f7eedd'); g.addColorStop(0.35, '#edd8ae'); g.addColorStop(0.62, '#dfc28c'); g.addColorStop(1, '#cfae74');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    // exact reference scratch-card bitmap (captured from the reference page's canvas)
    var bg = new Image();
    bg.onload = function () { ctx.globalCompositeOperation = 'source-over'; ctx.clearRect(0, 0, w, h); ctx.drawImage(bg, 0, 0, w, h); };
    bg.src = ASSET_BASE + 'scratch-surface.png';

    var drawing = false;
    function pos(e) {
      var r = c1.getBoundingClientRect();
      return { x: (e.clientX - r.left) * c1.width / r.width, y: (e.clientY - r.top) * c1.height / r.height };
    }
    function dot(p) {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.beginPath(); ctx.arc(p.x, p.y, 17, 0, 6.283); ctx.fill();
    }
    var revealed = false;
    var scribble = 0, lastPt = null;
    function check() {
      if (revealed) return;
      try {
        var d = ctx.getImageData(0, 0, w, h).data, clear = 0, total = 0;
        for (var y = 4; y < h; y += 8) for (var x = 4; x < w; x += 8) { total++; if (d[(y * w + x) * 4 + 3] < 40) clear++; }
        if (clear / total > 0.42) revealCard();
      } catch (e) {
        // file:// origin taints the canvas -> fall back to erased stroke length
        if (scribble > 1400) revealCard();
      }
    }
    function revealCard() {
      if (revealed) return; revealed = true;
      c1.style.transition = 'opacity 0.5s ease'; c1.style.opacity = '0'; c1.style.pointerEvents = 'none';
      confetti();
    }
    c1.addEventListener('pointerdown', function (e) {
      drawing = true; try { c1.setPointerCapture(e.pointerId); } catch (err) {}
      var p = pos(e); if (lastPt) scribble += Math.min(60, Math.hypot(p.x - lastPt.x, p.y - lastPt.y)); lastPt = p;
      dot(p);
    });
    c1.addEventListener('pointermove', function (e) {
      if (!drawing) return;
      var p = pos(e); if (lastPt) scribble += Math.min(60, Math.hypot(p.x - lastPt.x, p.y - lastPt.y)); lastPt = p;
      dot(p);
    });
    c1.addEventListener('pointerup', function () { drawing = false; check(); });
    c1.addEventListener('pointercancel', function () { drawing = false; check(); });

    function confetti() {
      var cx = c2.getContext('2d');
      var cols = ['#c9953a', '#e8b4a2', '#7fb07d', '#7aa7d6', '#e6c35c', '#d97b7b'];
      var parts = [];
      for (var k = 0; k < 70; k++) parts.push({ x: w / 2 + (Math.random() - 0.5) * 60, y: h * 0.45, vx: (Math.random() - 0.5) * 3.2, vy: -1.5 - Math.random() * 2.5, r: 1.5 + Math.random() * 2.5, c: cols[k % cols.length], life: 0 });
      var frames = 0;
      (function loop() {
        cx.clearRect(0, 0, w, h);
        parts.forEach(function (p) { p.vy += 0.06; p.x += p.vx; p.y += p.vy; cx.fillStyle = p.c; cx.beginPath(); cx.arc(p.x, p.y, p.r, 0, 6.283); cx.fill(); });
        frames++;
        if (frames < 110) requestAnimationFrame(loop); else cx.clearRect(0, 0, w, h);
      })();
    }
  }

  /* ------------------------------------------------------------ gallery */
  function initGallery() {
    var galImg = root.querySelector('img[src*="gallery/"]');
    if (!galImg) return;
    var slides = ['gallery/couple-1.png', 'gallery/couple-2.webp', 'gallery/couple-3.webp', 'gallery/couple-4.png', 'gallery/couple-5.png'].map(function (p) { return ASSET_BASE + p; });
    var gi = slides.indexOf(galImg.getAttribute('src'));
    if (gi < 0) gi = 2;
    var dots = [].slice.call(root.querySelectorAll('button[aria-label^="Go to slide"]'));
    function setSlide(i) {
      gi = (i + slides.length) % slides.length;
      galImg.src = slides[gi];
      galImg.alt = 'Riya & Naren Moment ' + (gi + 1);
      dots.forEach(function (d, k) {
        var on = k === gi;
        var dot = d.firstElementChild;
        if (dot) { dot.style.backgroundColor = on ? 'rgb(201, 149, 58)' : 'rgba(201, 149, 58, 0.25)'; dot.style.transform = on ? 'scale(1.3)' : 'none'; }
        var ring = d.querySelector('.absolute.inset-0');
        if (on && !ring) { ring = document.createElement('div'); ring.className = 'absolute inset-0 rounded-full border border-[#c9953a]/40 scale-150'; ring.style.transform = 'none'; ring.style.transformOrigin = '50% 50% 0px'; d.appendChild(ring); }
        if (!on && ring) ring.remove();
      });
    }
    var prev = root.querySelector('button[aria-label="Previous image"]');
    var next = root.querySelector('button[aria-label="Next image"]');
    if (prev) prev.addEventListener('click', function () { setSlide(gi - 1); restartAuto(); });
    if (next) next.addEventListener('click', function () { setSlide(gi + 1); restartAuto(); });
    dots.forEach(function (d, k) { d.addEventListener('click', function () { setSlide(k); restartAuto(); }); });
    var auto = null;
    function restartAuto() { if (auto) clearInterval(auto); auto = setInterval(function () { setSlide(gi + 1); }, 5200); }
    setSlide(gi);
    restartAuto();
    window.__ihGallerySet = function (i) { if (auto) { clearInterval(auto); auto = null; } setSlide(i); };
  }

  /* ------------------------------------------------------------ blessings carousel */
  /* measured live 2026-12-16: load state slide 1 (transform none, dot 1); auto-advance every 5.0 s (changes at
     0.66/5.78/10.68/15.82/20.74 s); Next/Prev wrap mod 2 and restart the timer; slide motion ~0.8 s ease-in-out. */
  function initBlessings() {
    var track = [].slice.call(root.querySelectorAll('div')).filter(function (d) { return (d.getAttribute('style') || '').indexOf('width: 200%') >= 0; })[0];
    if (!track) return;
    var bi = 0; // reference load state: first wish (captured DOM snapshot held a mid-transition frame)
    var wrap = track.parentElement.parentElement; // .relative.overflow-hidden.min-h-[160px]
    var nav = wrap.nextElementSibling && wrap.nextElementSibling.querySelector('.flex.gap-1\\.5');
    var dots = nav ? [].slice.call(nav.children) : [];
    function paint() {
      dots.forEach(function (d, k) {
        d.className = k === bi ? 'w-1.5 h-1.5 rounded-full cursor-pointer transition-all bg-[#c9953a] w-3' : 'w-1.5 h-1.5 rounded-full cursor-pointer transition-all bg-[#e6d6c3]';
      });
    }
    function apply(animate) {
      track.style.transition = animate ? 'transform 0.8s ease-in-out' : 'none';
      track.style.transform = bi === 0 ? 'none' : 'translateX(-50%)';
      paint();
    }
    var auto = null;
    function restartAuto() {
      if (auto) clearInterval(auto);
      auto = setInterval(function () { bi = (bi + 1) % 2; apply(true); }, 5000);
    }
    function setB(i) {
      bi = (i + 2) % 2;
      apply(true);
      restartAuto();
    }
    var prevB = root.querySelector('button[aria-label="Previous blessing"]');
    var nextB = root.querySelector('button[aria-label="Next blessing"]');
    if (prevB) prevB.addEventListener('click', function () { setB(bi - 1); });
    if (nextB) nextB.addEventListener('click', function () { setB(bi + 1); });
    apply(false); // clear the captured mid-transition transform; live load state is slide 1 / transform none
    restartAuto();
    window.__ihBlessingsSet = function (i) { if (auto) { clearInterval(auto); auto = null; } bi = ((i % 2) + 2) % 2; apply(false); };
  }

  /* ------------------------------------------------------------ RSVP + .ics + WhatsApp */
  function initRsvp() {
    var form = root.querySelector('#rsvp form');
    if (!form) return;
    var status = document.createElement('p');
    status.className = 'text-xs font-bold text-[#c9953a] text-center';
    status.style.display = 'none';
    form.appendChild(status);
    function fields() {
      var inputs = form.querySelectorAll('input');
      return {
        name: inputs[0] ? inputs[0].value.trim() : '',
        phone: inputs[1] ? inputs[1].value.trim() : '',
        status: form.querySelector('select') ? form.querySelector('select').value : 'attending',
        guests: inputs[2] ? inputs[2].value : '1',
        msg: form.querySelector('textarea') ? form.querySelector('textarea').value.trim() : '',
      };
    }
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var f = fields();
      status.style.display = 'block';
      if (!f.name) { status.textContent = 'Please enter your name.'; return; }
      status.textContent = 'Thank you, ' + f.name + '! Your RSVP has been recorded.';
    });
    var waBtn = [].slice.call(form.querySelectorAll('button[type="button"]')).filter(function (b) { return /whatsapp/i.test(b.textContent || ''); })[0];
    if (waBtn) waBtn.addEventListener('click', function () {
      var f = fields();
      var att = f.status === 'regret' ? 'Regretfully Declines' : 'Joyfully Accepts';
      var text = 'Hi Riya & Naren! ' + (f.status === 'regret' ? 'I am so sorry I will miss the celebration.' : "I'll be there to celebrate with you!") +
        '\n\nAttendance: ' + att + '\nGuests: ' + f.guests + (f.phone ? '\nContact: ' + f.phone : '') + (f.msg ? '\n\n' + f.msg : '');
      window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener');
    });
    var icsBtn = [].slice.call(root.querySelectorAll('button')).filter(function (b) { return /ICS/i.test(b.textContent || ''); })[0];
    if (icsBtn) icsBtn.addEventListener('click', function () {
      // BUG-4: host-edited names/date come from the page itself (the same DOM overlay the rest of the page uses), not baked strings
      var h1 = root.querySelector('main h1');
      var shortNames = (h1 && h1.innerText ? h1.innerText.replace(/\s+/g, ' ').trim() : '') || 'Riya & Naren';
      var fullNames = [];
      var cpl = root.querySelectorAll('#couple-section h3');
      for (var ci = 0; ci < cpl.length && fullNames.length < 2; ci++) {
        var ft = (cpl[ci].textContent || '').replace(/\s+/g, ' ').trim();
        if (ft) fullNames.push(ft);
      }
      if (fullNames.length < 2) fullNames = shortNames.split(' & ');
      var venueName = '';
      var spans = root.querySelectorAll('main span');
      for (var si = 0; si < spans.length; si++) {
        var stx = (spans[si].textContent || '').trim();
        if (stx.indexOf('\u2022') >= 0) { venueName = stx.split('\u2022').join(',').replace(/\s*,\s*/g, ', ').trim(); break; }
      }
      if (!venueName) venueName = 'The Royal Gardens, The Leela, New Delhi';
      var location = '';
      var gcal = root.querySelector('a[href*="calendar.google.com"]');
      try { if (gcal) location = new URL(gcal.href).searchParams.get('location') || ''; } catch (e) {}
      if (!location) location = 'The Royal Gardens, The Leela, Chanakyapuri, New Delhi, India';
      function p2(n) { return (n < 10 ? '0' : '') + n; }
      function utc(d) {
        return d.getUTCFullYear() + p2(d.getUTCMonth() + 1) + p2(d.getUTCDate()) + 'T' + p2(d.getUTCHours()) + p2(d.getUTCMinutes()) + p2(d.getUTCSeconds()) + 'Z';
      }
      var d0 = new Date(TARGET), d1 = new Date(TARGET + 5 * 3600 * 1000);
      var slug = shortNames.toLowerCase().replace(/&/g, ' ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
      var ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//InvitationHub//Wedding Invitation//EN', 'BEGIN:VEVENT',
        'UID:' + slug + '-wedding-' + d0.getUTCFullYear() + '@invitationhub.local', 'DTSTAMP:20261216T000000Z',
        'DTSTART:' + utc(d0), 'DTEND:' + utc(d1),
        'SUMMARY:' + shortNames + ' - Wedding Celebration',
        'DESCRIPTION:Join us in celebrating the wedding ceremony of ' + fullNames.join(' & ') + ' at ' + venueName + '.',
        'LOCATION:' + location, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
      var blob = new Blob([ics], { type: 'text/calendar' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = slug + '-wedding-' + d0.getUTCFullYear() + '.ics';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    });
  }

  /* ------------------------------------------------------------ gift wishes box */
  function initGift() {
    var img = root.querySelector('img[src*="gift-box"]');
    if (!img) return;
    var closed = img.parentElement; // div.cursor-pointer.group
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
  }

  initReveal();
  initBlessings();
  initRsvp();
  initGift();
  var sb0 = document.getElementById('ih-sound-btn');
  if (sb0) sb0.addEventListener('click', function () { sb0.classList.toggle('is-muted'); });
  // hero content scroll parallax (reference: translateY(-50px) clamped)
  var heroInner = root.querySelector('main section div[class*="z-20"][class*="min-h-[100vh]"]');
  if (heroInner) {
    var onScroll = function () { heroInner.style.transform = 'translateY(' + (-Math.min(50, Math.max(0, window.scrollY) * 0.05)).toFixed(1) + 'px)'; };
    window.addEventListener('scroll', onScroll, { passive: true });
  }
})();
