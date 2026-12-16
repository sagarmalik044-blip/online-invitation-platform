/* InvitationHub clone runtime — our own vanilla JS for the 1:1 Starry Serenade page clone (design 50).
   Everything here is our code: opener reveal, scroll reveals, countdown, moon hold-to-reveal,
   registry box, RSVP modal, sound button visual state. No network fetches, no third-party code. */
(function () {
  'use strict';
  var doc = document.documentElement;
  var opener = document.getElementById('opener-overlay');
  var main = document.getElementById('main-content-wrapper');
  var soundRoot = document.getElementById('ih-sound-root');
  var soundBtn = document.getElementById('ih-sound-btn');

  /* ------------------------------------------------------------ scroll reveal */
  function initReveal() {
    var els = [].slice.call(document.querySelectorAll('.reveal-on-scroll'));
    function show(el) { el.classList.add('is-inview'); }
    if (!('IntersectionObserver' in window)) { els.forEach(show); return; }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { show(en.target); io.unobserve(en.target); } });
    }, { threshold: 0.1 });
    els.forEach(function (el) { io.observe(el); });
    els.forEach(function (el) {
      var r = el.getBoundingClientRect();
      if (r.top < window.innerHeight && r.bottom > 0) { show(el); io.unobserve(el); }
    });
  }

  /* ------------------------------------------------------------ opener (measured: CTA disabled "Aligning Stars..." → enabled "Tap to Open"; click → fade ~1 s → main revealed) */
  var ctaBtn = document.getElementById('opener-cta-btn');
  var ctaText = document.getElementById('opener-cta-text');
  if (ctaBtn) {
    setTimeout(function () {
      if (ctaText) ctaText.textContent = 'Tap to Open';
      ctaBtn.disabled = false;
      ctaBtn.setAttribute('aria-disabled', 'false');
    }, 1800);
  }
  var opened = false;
  function openInvitation() {
    if (opened) return;
    opened = true;
    if (opener) opener.classList.add('is-opening');
    setTimeout(function () { if (opener) opener.classList.add('is-fading'); }, 250);
    setTimeout(function () {
      if (opener) opener.classList.add('is-gone');
      if (main) { main.classList.remove('is-concealed'); main.classList.add('is-revealed'); }
      doc.classList.remove('is-locked');
      var langRoot = document.getElementById('floating-lang-root');
      if (langRoot) langRoot.classList.remove('is-hidden');
      if (soundRoot) soundRoot.classList.remove('is-hidden');
      if (soundBtn) { soundBtn.classList.remove('is-muted'); soundBtn.setAttribute('aria-pressed', 'true'); }
      startCountdown();
      initReveal();
      window.scrollTo(0, 0);
    }, 1000);
  }
  ['opener-cta-btn', 'wax-seal-btn'].forEach(function (id) {
    var b = document.getElementById(id);
    if (!b) return;
    b.addEventListener('click', openInvitation);
    b.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openInvitation(); } });
  });

  /* ------------------------------------------------------------ countdown (12 Sep 2031, 17:00 IST = 11:30 UTC — inferred from the live tick) */
  var TARGET = new Date(window.__IH_TARGET || '2031-09-12T11:30:00.000Z').getTime();
  var cdTimer = null;
  function startCountdown() {
    if (cdTimer) return;
    var d = document.getElementById('cd-days'), h = document.getElementById('cd-hours'), m = document.getElementById('cd-mins'), s = document.getElementById('cd-secs');
    if (!d || !h || !m || !s) return;
    function pad(n) { return (n < 10 ? '0' : '') + n; }
    function tick() {
      var diff = Math.max(0, TARGET - Date.now());
      var t = Math.floor(diff / 1000);
      d.textContent = String(Math.floor(t / 86400));
      h.textContent = pad(Math.floor((t % 86400) / 3600));
      m.textContent = pad(Math.floor((t % 3600) / 60));
      s.textContent = pad(t % 60);
    }
    tick();
    cdTimer = setInterval(tick, 1000);
  }

  /* ------------------------------------------------------------ moon hold-to-reveal (measured: reveal at ~1.3–1.4 s hold) */
  var moon = document.getElementById('moon-trigger');
  var details = document.getElementById('countdown-details');
  var ring = document.getElementById('moon-progress-ring');
  var label = document.getElementById('moon-hold-label');
  var HOLD_MS = 1300;
  var holdStart = null, holdRaf = null, revealed = false;
  function paintHold(p) {
    if (ring) ring.style.strokeDashoffset = String(298.451 * (1 - p));
    if (label) label.textContent = 'Unlocking... ' + Math.round(p * 100) + '%';
  }
  function holdTick() {
    if (holdStart === null) return;
    var p = Math.min(1, (Date.now() - holdStart) / HOLD_MS);
    paintHold(p);
    if (p >= 1) { revealCountdown(); return; }
    holdRaf = requestAnimationFrame(holdTick);
  }
  function revealCountdown() {
    revealed = true;
    if (details) details.style.display = 'flex';
    paintHold(1);
    holdStart = null;
    if (holdRaf) { cancelAnimationFrame(holdRaf); holdRaf = null; }
  }
  function startHold() {
    if (revealed || holdStart !== null) return;
    holdStart = Date.now();
    holdTick();
  }
  function cancelHold() {
    if (revealed || holdStart === null) return;
    holdStart = null;
    if (holdRaf) { cancelAnimationFrame(holdRaf); holdRaf = null; }
    if (ring) ring.style.strokeDashoffset = '298.451';
    if (label) label.textContent = 'Hold Moon to Reveal';
  }
  if (moon) {
    moon.addEventListener('pointerdown', function (e) { e.preventDefault(); startHold(); });
    window.addEventListener('pointerup', cancelHold);
    window.addEventListener('pointercancel', cancelHold);
    moon.addEventListener('pointerleave', cancelHold);
    moon.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); revealCountdown(); } });
  }

  /* ------------------------------------------------------------ registry box */
  var regTrigger = document.getElementById('gift-closed-trigger');
  var regCard = document.getElementById('registry-open-card');
  var regClose = document.getElementById('registry-close-btn');
  if (regTrigger && regCard) {
    function openReg() { regTrigger.style.display = 'none'; regCard.style.display = 'flex'; }
    function closeReg() { regTrigger.style.display = 'flex'; regCard.style.display = 'none'; }
    regTrigger.addEventListener('click', openReg);
    regTrigger.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openReg(); } });
    if (regClose) regClose.addEventListener('click', closeReg);
  }

  /* ------------------------------------------------------------ RSVP modal (submit opens WhatsApp, no reference phone number) */
  var rsvpOpen = document.getElementById('rsvp-open-modal-btn');
  var backdrop = document.getElementById('rsvp-modal-backdrop');
  var modalClose = document.getElementById('modal-close-btn');
  var rsvpForm = document.getElementById('rsvp-form');
  if (rsvpOpen && backdrop) {
    function openModal() { backdrop.classList.remove('is-hidden'); doc.classList.add('is-locked'); }
    function closeModal() { backdrop.classList.add('is-hidden'); doc.classList.remove('is-locked'); }
    rsvpOpen.addEventListener('click', openModal);
    if (modalClose) modalClose.addEventListener('click', closeModal);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !backdrop.classList.contains('is-hidden')) closeModal(); });
    var attBtns = [].slice.call(backdrop.querySelectorAll('.att-choice-btn'));
    attBtns.forEach(function (b) {
      b.addEventListener('click', function () {
        attBtns.forEach(function (x) { x.classList.remove('is-selected'); });
        b.classList.add('is-selected');
      });
    });
    if (rsvpForm) rsvpForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var nameEl = document.getElementById('rsvp-name');
      var name = nameEl ? nameEl.value.trim() : '';
      if (!name) { if (nameEl) nameEl.focus(); return; }
      var sel = backdrop.querySelector('.att-choice-btn.is-selected');
      var yes = !sel || sel.getAttribute('data-att') !== 'no';
      var guestsEl = document.getElementById('rsvp-guests');
      var guests = guestsEl ? guestsEl.value : '1';
      var dietEl = document.getElementById('rsvp-dietary');
      var msgEl = document.getElementById('rsvp-message');
      var text = 'Hi Aarav & Maya! ' + (yes ? "I'll be there to celebrate with you!" : "I can't make it — wishing you both all the love.") +
        '\n\nGuest Name: ' + name + '\nAttendance: ' + (yes ? 'Yes' : 'No') + '\nGuests: ' + guests +
        (dietEl && dietEl.value.trim() ? '\nDietary: ' + dietEl.value.trim() : '') +
        (msgEl && msgEl.value.trim() ? '\nMessage: ' + msgEl.value.trim() : '');
      window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener');
      closeModal();
    });
  }

  /* ------------------------------------------------------------ sound button (visual state only — the clone ships no audio) */
  if (soundBtn) soundBtn.addEventListener('click', function () {
    var muted = soundBtn.classList.toggle('is-muted');
    soundBtn.setAttribute('aria-pressed', muted ? 'false' : 'true');
  });
})();
