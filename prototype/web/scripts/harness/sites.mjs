// Site profiles for the harness. The reference is observed as a black box: only element boxes,
// computed styles, scroll position and timings are read (MASTER_PROMPT section 4.2). Selectors were
// found with explore.mjs (visitor-visible DOM). Our site is measured with the same probes and the
// same input, so every number is comparable.
export const SITES = {
  ref: {
    label: 'reference',
    url: 'https://lusion.co/',
    external: true,
    ready: `(() => { const p = document.querySelector('#preloader'); return !!p && p.getBoundingClientRect().height === 0; })()`,
    gone: '#preloader',
    offset: `(() => { const e = document.querySelector('#page-container'); return e ? -new DOMMatrix(getComputedStyle(e).transform).m42 : 0; })()`,
    probes: {
      load: [
        { id: 'digits', sel: '.preloader-percent-digit-num', all: true, live: true, what: ['r', 'n', 'm'] },
        { id: 'pre', sel: '#preloader *', all: true, live: true, max: 40, what: ['k', 'r', 'o', 'm'] },
        { id: 'cover', sel: '#preloader', live: true, what: ['r', 'o'] },
        { id: 'words', sel: '#home-hero-title .word', all: true, live: true, what: ['r', 'o', 'm'] },
        { id: 'head', sel: '#header-logo, #header-right-sound-btn, #header-right-talk-btn, #header-right-menu-btn', all: true, live: true, what: ['k', 'r', 'o', 'm'] },
        { id: 'hint', sel: '#home-hero-scroll .word', all: true, live: true, what: ['r', 'o', 'm'] },
        { id: 'cross', sel: '#home-hero-scroll-container-crosses > *', all: true, live: true, max: 6, what: ['m'] },
      ],
      scroll: [
        { id: 'anchor', auto: 'anchors', n: 7, what: ['r'] },
        { id: 'off', sel: '#page-container', what: ['m'] },
        { id: 'header', sel: '#header-container', what: ['r', 'o', 'm'] },
        { id: 'logo', sel: '#header-logo', what: ['c'] },
        { id: 'ind', sel: '#scroll-indicator', what: ['o'] },
        { id: 'indbar', sel: '#scroll-indicator-bar', what: ['r'] },
      ],
      hero: [
        { id: 'off', sel: '#page-container', what: ['m'] },
        { id: 'title', sel: '#home-hero-title', what: ['r', 'o'] },
        { id: 'frame', sel: '#home-hero-visual-container', what: ['r', 's:border-radius', 'clip'] },
        { id: 'hint', sel: '#home-hero-scroll', what: ['r', 'o'] },
        { id: 't1', sel: '#home-reel-title-line-1', what: ['r', 'o', 'm'] },
        { id: 't2', sel: '#home-reel-title-line-2', what: ['r', 'o', 'm'] },
        { id: 'desc', sel: '#home-reel-desc', what: ['r', 'o'] },
        { id: 'thumb', sel: '#home-reel-thumb', what: ['r', 'o', 'm'] },
        { id: 'video', sel: '#home-reel-video-container', what: ['r', 'm', 's:border-radius', 'clip'] },
        { id: 'vtitle', sel: '#home-reel-video-title', what: ['r', 'o', 'm'] },
      ],
      pointer: {
        target: '#header-right-talk-btn',
        probes: [
          { id: 'btn', sel: '#header-right-talk-btn', what: ['r', 'bg', 'm'] },
          { id: 'parts', sel: '#header-right-talk-btn *', all: true, max: 12, what: ['k', 'r', 'o', 'm', 'bg'] },
        ],
        follower: null,
      },
      menu: {
        button: '#header-right-menu-btn',
        probes: [
          { id: 'cards', sel: '#header-menu-links, #header-menu-newsletter, #header-menu-labs', all: true, what: ['r', 'o', 'm'] },
          { id: 'links', sel: '.header-menu-link-text', all: true, max: 4, what: ['r', 'o', 'm'] },
          { id: 'btnparts', sel: '#header-right-menu-btn-text, #header-right-menu-btn-text-close, #header-right-menu-btn-dots', all: true, what: ['k', 'm'] },
          { id: 'wash', sel: '#header-background', what: ['o', 'bg', 'r'] },
        ],
      },
      list: {
        at: 3150,
        item: '.project-item',
        probes: [
          { id: 'item', sel: '.project-item', what: ['r', 'm'] },
          { id: 'icon', sel: '.project-item .project-item-line-2-icon', what: ['r', 'm', 'o'] },
          { id: 'letters', sel: '.project-item:first-child .project-item-line-2-inner-list', all: true, max: 30, what: ['r', 'm'] },
          { id: 'image', sel: '.project-item .project-item-image', what: ['r', 'm', 'clip'] },
          { id: 'line1', sel: '.project-item .project-item-line-1', what: ['r', 'o', 'm'] },
        ],
      },
      reveal: [
        { at: 2200, key: 'chars', sel: '#home-featured-title .char', name: 'featured title (chars)' },
        { at: 2200, key: 'lines', sel: '#home-featured-disclaimer .line', name: 'featured note (lines)' },
        { at: 5980, key: 'words', sel: '.goal-title-line-wrapper .word', name: 'journey title (words)' },
      ],
      route: { link: '.header-menu-link-text', linkIndex: 1, overlay: '#transition-overlay', canvas: '#canvas', title: 'h1 .word, h1 .char, h1' },
      end: { bar: '#scroll-nav-next-bar-inner' },
    },
  },
  ours: {
    label: 'ours',
    url: 'http://localhost:5174/',
    external: false,
    ready: `(() => { const m = window.__ihMeasure; return !!m && m.opening().phase === 'done'; })()`,
    gone: '.opening',
    offset: `scrollY`,
    probes: {
      load: [
        { id: 'digits', sel: '.op-strip', all: true, live: true, what: ['r', 'n', 'm'] },
        { id: 'pre', sel: '.op-line-fill, .op-status, .op-word, .op-count', all: true, live: true, what: ['k', 'r', 'o', 'm'] },
        { id: 'cover', sel: '.opening', live: true, what: ['r', 'o'] },
        // hero title pieces: words since 2026-11-18 (the reference's pieces are words too; before that our pieces were lines)
        { id: 'words', sel: '.jr-copy--name .jw', all: true, live: true, what: ['r', 'o', 'm'] },
        { id: 'head', sel: '[data-hd-in]', all: true, live: true, what: ['k', 'r', 'o', 'm'] },
        { id: 'hint', sel: '.jr-copy--name [data-fade], .jr-copy--name .jr-sub', all: true, live: true, what: ['r', 'o', 'm'] },
        { id: 'cross', sel: '.jr-rail', all: true, live: true, what: ['m'] },
      ],
      scroll: [
        { id: 'anchor', auto: 'anchors', n: 7, what: ['r'] },
        { id: 'off', sel: 'html', what: ['m'] },
        { id: 'header', sel: '.site-header', what: ['r', 'o', 'm'] },
        { id: 'logo', sel: '.hd-logo', what: ['c'] },
        // the scroll indicator (B12) since 2026-11-18; before, the journey rail stood in for it
        { id: 'ind', sel: '.scroll-ind', what: ['o'] },
        { id: 'indbar', sel: '.scroll-ind-bar', what: ['r'] },
      ],
      hero: [
        { id: 'off', sel: 'html', what: ['m'] },
        { id: 'title', sel: '#jr-title-name', what: ['r', 'o'] },
        // hero one's inset frame since owner decision L-36 (2026-11-18), the equivalent of the reference's hero visual
        // container; before, the full-bleed canvas
        { id: 'frame', sel: '.hero-frame', what: ['r', 's:border-radius', 'clip'] },
        { id: 'hint', sel: '.jr-copy--name .jr-sub', what: ['r', 'o'] },
        { id: 't1', sel: '.jr-copy--name', what: ['r', 'o', 'm'] },
        { id: 't2', sel: '.jr-copy--invite', what: ['r', 'o', 'm'] },
        { id: 'desc', sel: '#jr-title-invite', what: ['r', 'o'] },
        { id: 'thumb', sel: '.jr-sticky', what: ['r', 'o', 'm'] },
        { id: 'video', sel: '.jr-copies', what: ['r', 'm', 's:border-radius', 'clip'] },
        { id: 'vtitle', sel: '.jr-rail', what: ['r', 'o', 'm'] },
      ],
      pointer: {
        target: '.site-header .pill:not(.menu-btn):not(.lang-btn)',
        probes: [
          { id: 'btn', sel: '.site-header .pill:not(.menu-btn):not(.lang-btn)', what: ['r', 'bg', 'm'] },
          { id: 'parts', sel: '.site-header .pill:not(.menu-btn):not(.lang-btn) *', all: true, max: 12, what: ['k', 'r', 'o', 'm', 'bg'] },
          { id: 'ring', sel: '.cursor-ring', what: ['r', 'o', 'm'] },
          { id: 'dot', sel: '.cursor-dot', what: ['r', 'o', 'm'] },
        ],
        follower: ['.cursor-ring', '.cursor-dot'],
      },
      menu: {
        button: '.menu-btn',
        probes: [
          { id: 'cards', sel: '#site-menu [data-menu-item]', all: true, live: true, what: ['r', 'o', 'm'] },
          { id: 'links', sel: '#site-menu .menu-link', all: true, live: true, max: 6, what: ['r', 'o', 'm'] },
          { id: 'btnparts', sel: '.menu-btn *', all: true, max: 6, what: ['k', 'm'] },
          // the page wash under the menu since 2026-11-18 (the equivalent of the reference's wash); before, the wipe layer
          { id: 'wash', sel: '.menu-wash', live: true, what: ['o', 'bg', 'r', 'clip'] },
        ],
      },
      list: {
        at: null,
        anchorSel: '#featured .feat-list',
        item: '.feat-row',
        probes: [
          { id: 'item', sel: '.feat-row', what: ['r', 'm'] },
          { id: 'icon', sel: '.feat-row .feat-arrow', what: ['r', 'm', 'o'] },
          { id: 'letters', sel: '.feat-list li:first-child .feat-name .ch', all: true, max: 30, what: ['r', 'm'] },
          { id: 'image', sel: '.preview-card', what: ['r', 'm', 'clip', 'o'] },
          { id: 'line1', sel: '.feat-list li:first-child .feat-line', what: ['r', 'o', 'm'] },
        ],
      },
      reveal: [
        { anchorSel: '#featured .feat-list', key: 'chars', sel: '#featured .feat-list .feat-name .ch', name: 'featured names (chars)' },
        // the equivalent of the reference's featured note (lines), added 2026-11-18 when our note became a line reveal
        { anchorSel: '#featured .feat-head', key: 'lines', sel: '#featured .feat-note .fl', name: 'featured note (lines)' },
        { anchorSel: '#approach .intro-statement', key: 'words', sel: '#approach .intro-statement .w', name: 'intro statement (words)' },
      ],
      route: { link: '#site-menu .menu-link', linkIndex: 1, overlay: '.route-wipe', canvas: '.stage-canvas', title: 'h1 .ln-i, h1' },
      end: { bar: '.continue-fill' },
    },
  },
};
