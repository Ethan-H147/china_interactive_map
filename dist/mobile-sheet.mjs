// Phones: the visible sidebar is a bottom sheet over a full-screen map (styles in
// mobile-sheet.css). Three heights: peek (search and tabs), half and full. It opens
// to half when a region is selected or a tab is chosen, to full for search, and
// tucks back to peek when the map is panned. Desktop layouts are untouched.
const query = matchMedia('(max-width: 760px)');
const root = document.documentElement;
const states = ['peek', 'half', 'full'];
let state = 'peek', drag = null;
let search = null;

const visibleSidebar = () => [...document.querySelectorAll('aside.sidebar')].find(a => !a.hidden && getComputedStyle(a).display !== 'none');
// During a round, the tucked-away sheet still shows the question, answer box and its buttons.
const quizParts = '.quiz-progress, .quiz-question-heading, .name-entry, .quiz-feedback, .quiz-round-actions';
function quizPeek(aside) {
  const scroll = aside?.dataset.quiz === 'true' && aside.querySelector('.sidebar-scroll');
  const parts = scroll ? [...scroll.querySelectorAll(quizParts)].filter(el => el.getClientRects().length) : [];
  if (!parts.length) return 0;
  const top = scroll.getBoundingClientRect().top - scroll.scrollTop;
  return Math.max(...parts.map(el => el.getBoundingClientRect().bottom)) - top + 16;
}
const quizResize = new ResizeObserver(() => { if (!drag) apply(state); }), quizWatched = new WeakSet();
// The layout viewport: unlike the visual viewport, it keeps its height while a keyboard is open.
const screenHeight = () => root.clientHeight || innerHeight;
let keyboard = 0, quizShown = false;
function heights() {
  const aside = visibleSidebar(), tools = aside?.querySelector('.sidebar-tools'), handle = aside?.querySelector('.sheet-handle');
  const safeBottom = aside ? parseFloat(getComputedStyle(aside).paddingBottom) || 0 : 0;
  const quiz = quizPeek(aside);
  aside?.toggleAttribute('data-quiz-peek', quiz > 0);
  const start = root.dataset.atlas === 'start';
  const peek = start ? Math.round(Math.max(160, Math.min(340, screenHeight() * .35))) :
    Math.round((handle?.offsetHeight || 26) + (quiz || (tools?.offsetHeight ?? 120) + 14) + safeBottom);
  if (start) root.style.setProperty('--start-peek', peek + 'px');
  // An open keyboard takes the bottom of the screen; the sheet sits on top of it.
  // A quiz hides the header; its close button then marks the top of the free space.
  const header = document.querySelector('.site-header'), top = header?.getClientRects().length ? header : document.querySelector('.map-top');
  const room = screenHeight() - keyboard, headerBottom = top?.getBoundingClientRect().bottom ?? 60;
  const full = Math.max(80, Math.floor(room - headerBottom - 10));
  // Reserve a usable map even for a multiline quiz answer on a short phone.
  // Overflow stays scrollable and dragging the handle still reveals the full panel.
  const tucked = quiz && !keyboard ? Math.min(peek, Math.round(room * .54)) : peek;
  // A half panel needs room below the tabs for at least one row of content.
  const short = room <= 540 && root.clientWidth >= 540;
  const half = Math.max(Math.round(room * (short ? .44 : .48)), tucked + (quiz ? 48 : short ? 70 : 112));
  return {peek: Math.min(tucked, full), half: Math.min(full, half), full};
}
function ensureHandle(aside) {
  if (!aside || aside.querySelector(':scope > .sheet-handle')) return;
  const handle = document.createElement('button');
  handle.type = 'button'; handle.className = 'sheet-handle';
  aside.prepend(handle);
}
// Keep all five tools when the stack fits, otherwise lay them out across
// the map's bottom edge. Leave room for answer insets and the sources button.
function fitControls(sheet) {
  const side = document.querySelector('.map-side'), top = document.querySelector('.map-top');
  delete root.dataset.controls;
  if (!side || !query.matches) return;
  const space = screenHeight() - keyboard - sheet - (top?.getBoundingClientRect().bottom ?? 0) - 8;
  const fits = () => side.offsetHeight + (parseFloat(getComputedStyle(side).bottom) || 0) <= space;
  if (fits()) return;
  const inset = document.querySelector('.quiz-insets:not([hidden]), #name-map-prompt:not([hidden])');
  if (!inset?.getClientRects().length && space >= 60) {
    // Two short columns keep the center of a narrow map clear.
    if (space >= 154 && root.clientWidth < 540) {
      root.dataset.controls = 'split';
      return;
    }
    root.dataset.controls = 'row';
    if (side.offsetWidth + 72 <= root.clientWidth) return;
  }
  root.dataset.controls = 'compact';
  if (!fits()) root.dataset.controls = 'none';
}
function apply(next, px) {
  if (!query.matches) return;
  if (search && px === undefined && (next !== 'full' || search.aside !== visibleSidebar())) endSearch(true);
  placeHistoricalControl();
  document.querySelectorAll('aside.sidebar').forEach(ensureHandle);
  const h = heights(), quiz = !!visibleSidebar()?.hasAttribute('data-quiz-peek');
  // A round opens on the compact question view, leaving the map in sight.
  if (px === undefined && quiz && !quizShown) next = 'peek';
  quizShown = quiz;
  state = next;
  root.dataset.sheet = next;
  const sheet = px ?? h[next];
  root.style.setProperty('--sheet-height', sheet + 'px');
  fitControls(sheet);
  if (px === undefined) document.dispatchEvent(new Event('atlas-sheet-snap'));
  if (next === 'peek' && px === undefined) visibleSidebar()?.querySelector('.sidebar[data-quiz-peek] .sidebar-scroll')?.scrollTo(0, 0);
  // A question that wraps differently, or feedback appearing, resizes the tucked sheet.
  for (const el of visibleSidebar()?.querySelectorAll(`.sidebar-scroll :is(${quizParts})`) || []) {
    if (!quizWatched.has(el)) { quizWatched.add(el); quizResize.observe(el); }
  }
  for (const handle of document.querySelectorAll('.sheet-handle')) {
    handle.setAttribute('aria-expanded', String(next !== 'peek'));
    handle.setAttribute('aria-label', next === 'full' ? 'Collapse panel' : 'Expand panel');
  }
}
const atLeast = target => { if (states.indexOf(state) < states.indexOf(target)) apply(target); };

// Drag the handle or the search/tab strip; a tap on the handle steps through heights.
document.addEventListener('pointerdown', event => {
  if (!query.matches) return;
  const aside = event.target.closest?.('aside.sidebar'), onHandle = !!event.target.closest('.sheet-handle');
  if (!aside || !(onHandle || event.target.closest('.sidebar-tools')) || (!onHandle && event.target.closest('input, button, a, select, label'))) return;
  if (drag || !event.isPrimary || event.button !== 0) return;
  drag = {pointer: event.pointerId, y: event.clientY, start: heights()[state], moved: 0, onHandle, last: event.clientY, time: event.timeStamp, velocity: 0};
  root.dataset.sheetDragging = '';
});
addEventListener('pointermove', event => {
  if (!drag || event.pointerId !== drag.pointer) return;
  // Speed comes from the input events' own timestamps, so a slow device that handles
  // events late still measures a flick at the speed the finger moved.
  const {peek, full} = heights(), now = event.timeStamp;
  drag.moved = Math.max(drag.moved, Math.abs(event.clientY - drag.y));
  drag.velocity = (drag.last - event.clientY) / Math.max(1, now - drag.time); drag.last = event.clientY; drag.time = now;
  if (drag.moved > 6) apply(state, Math.min(full, Math.max(peek, drag.start + drag.y - event.clientY)));
});
addEventListener('pointerup', event => {
  if (!drag || event.pointerId !== drag.pointer) return;
  const current = drag; drag = null; delete root.dataset.sheetDragging;
  if (current.moved <= 6) { if (current.onHandle) apply(states[(states.indexOf(state) + 1) % states.length]); return; }
  const h = heights(), height = parseFloat(root.style.getPropertyValue('--sheet-height'));
  // Snap to the height nearest where the release is heading (a short throw of the current
  // speed), so a quick flick moves at least one step and a fast long drag lands where it ends.
  const nearest = target => states.reduce((best, s) => Math.abs(h[s] - target) < Math.abs(h[best] - target) ? s : best, 'peek');
  let next = nearest(height + current.velocity * 200);
  if (Math.abs(current.velocity) > .5 && next === state) { const i = states.indexOf(state) + (current.velocity > 0 ? 1 : -1); next = states[Math.max(0, Math.min(2, i))]; }
  apply(next);
});
// Keyboard access: Enter or Space on the focused handle steps through the heights, like a
// tap. The keys are handled directly (and their default click suppressed), so a touch tap,
// which pointerup already handles, can never count twice.
document.addEventListener('keydown', event => {
  if (!query.matches || (event.key !== 'Enter' && event.key !== ' ') || !event.target.closest?.('.sheet-handle')) return;
  event.preventDefault();
  if (!event.repeat) apply(states[(states.indexOf(state) + 1) % states.length]);
});
document.addEventListener('keyup', event => { if (query.matches && event.key === ' ' && event.target.closest?.('.sheet-handle')) event.preventDefault(); });
addEventListener('pointercancel', event => { if (drag && event.pointerId === drag.pointer) { drag = null; delete root.dataset.sheetDragging; apply(state); } });

// Keep Cancel available even when dismissing the keyboard blurs the input.
function endSearch(clear) {
  if (!search) return;
  const {input, aside, cancel} = search;
  search = null;
  input.blur();
  cancel.remove();
  delete aside.dataset.searching;
  if (clear && input.value) {
    input.value = '';
    input.dispatchEvent(new Event('input', {bubbles: true}));
  }
}
function cancelSearch() {
  if (!search) return;
  const {previous} = search;
  endSearch(true);
  apply(previous);
}
// Keep focus until click. Otherwise the keyboard can close on mousedown,
// moving a scrolled result out from under the tap before it is selected.
document.addEventListener('mousedown', event => {
  if (event.button === 0 && search && document.activeElement === search.input &&
      event.target.closest?.('.sidebar[data-searching] :is(.search-result,.search-cancel,.country-option)')) {
    event.preventDefault();
  }
});
document.addEventListener('focusin', event => {
  const input = event.target;
  if (!query.matches || !input.matches?.('aside.sidebar .sidebar-tools .search-wrap input, .startup-sidebar #country-search')) return;
  if (search?.input !== input) {
    endSearch(true);
    const aside = input.closest('aside'), cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'search-cancel';
    cancel.textContent = 'Cancel';
    cancel.addEventListener('click', cancelSearch);
    search = {input, aside, cancel, previous: state === 'half' ? 'half' : 'peek'};
    aside.dataset.searching = '';
    input.after(cancel);
  }
  apply('full');
});
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || event.isComposing || !search || search.input !== event.target) return;
  event.preventDefault();
  cancelSearch();
}, true);
document.addEventListener('click', event => {
  const tab = event.target.closest?.('aside.sidebar .panel-tabs button');
  if (!tab) return;
  endSearch(true);
  tab.closest('aside').querySelector('.sidebar-scroll')?.scrollTo(0, 0);
  if (query.matches) atLeast('half');
});

// Selecting a region opens the sheet to half; clearing it tucks the sheet away.
const selected = () => { const crumb = document.getElementById('breadcrumb-region'); return !!crumb && !crumb.hidden; };
let wasSelected = false;
// Reselecting the same search result leaves the breadcrumb text unchanged.
document.addEventListener('click', event => {
  if (!query.matches || state !== 'full' || !event.target.closest?.('aside.sidebar .search-result')) return;
  endSearch(false);
  if (selected()) apply('half');
}, true);
new MutationObserver(records => {
  if (!query.matches) return;
  const nowSelected = selected();
  const regionTab = records.some(r => r.attributeName === 'aria-pressed' && r.target.getAttribute('aria-pressed') === 'true' && /tab-(explore|quiz)$/.test(r.target.id));
  if (nowSelected && !wasSelected || regionTab) atLeast('half');
  else if (!nowSelected && wasSelected && state === 'half') apply('peek');
  else if (records.some(r => r.attributeName === 'data-quiz' || r.attributeName === 'hidden' && r.target.matches?.('aside.sidebar'))) apply(state);
  wasSelected = nowSelected;
}).observe(document.body, {subtree: true, attributes: true, attributeFilter: ['hidden', 'aria-pressed', 'data-quiz']});
// Choosing a place (from search, a list or the map) shows it: a full sheet comes down to
// half, so the selected region is visible above it.
let crumbText='';
const crumb=document.getElementById('breadcrumb-region');
if(crumb)new MutationObserver(()=>{
 if(!query.matches)return;
 const text=crumb.hidden?'':crumb.textContent;
 if(text&&text!==crumbText){if(state==='full')apply('half');else atLeast('half');}
 crumbText=text;
}).observe(crumb,{childList:true,characterData:true,subtree:true,attributes:true,attributeFilter:['hidden']});
// The startup panel gives way to the country's own sidebar; measure that one.
// A new country starts with the sheet tucked away.
new MutationObserver(records => apply(records.some(r => r.attributeName === 'data-atlas') ? 'peek' : state)).observe(root, {attributes: true, attributeFilter: ['data-starting', 'data-atlas']});

// Panning the map tucks the sheet down so the map is in view.
let mapTouch = null;
document.addEventListener('pointerdown', event => { mapTouch = query.matches && event.target.closest?.('#map') ? {x: event.clientX, y: event.clientY} : null; });
addEventListener('pointermove', event => {
  if (!mapTouch || state === 'peek' || Math.hypot(event.clientX - mapTouch.x, event.clientY - mapTouch.y) < 12) return;
  mapTouch = null; apply('peek');
});

function placeHistoricalControl() {
  const button = document.getElementById('historical-snapshot');
  if (!button) return;
  for (const aside of document.querySelectorAll('aside.sidebar')) {
    const tab = aside.querySelector('.panel-tabs button[id$="tab-layers"]');
    const panel = tab && document.getElementById(tab.getAttribute('aria-controls'));
    const tools = aside.querySelector('.sidebar-tools');
    for (const extra of aside.querySelectorAll('.historical-note, .country-parent-link')) {
      const target = query.matches ? panel : tools;
      if (target && extra.parentElement !== target) target.append(extra);
    }
  }
  if (!query.matches) {
    const title = document.querySelector('.site-header h1');
    if (title && button.previousElementSibling !== title) title.after(button);
    return;
  }
  const aside = visibleSidebar(), tab = aside?.querySelector('.panel-tabs button[id$="tab-layers"]');
  const panel = tab && document.getElementById(tab.getAttribute('aria-controls'));
  if (panel && button.parentElement !== panel) panel.prepend(button);
}

// The breadcrumb row sits below the header pill, however tall the pill and the
// status bar make it on a given phone.
function placeBelowHeader() {
  const header = document.querySelector('.site-header');
  if (query.matches && header?.offsetHeight) root.style.setProperty('--header-bottom', Math.ceil(header.getBoundingClientRect().bottom) + 'px');
}
new ResizeObserver(placeBelowHeader).observe(document.querySelector('.site-header'));
// Allow longer country names to use a second line before truncating them.
const countryTitle = document.getElementById('atlas-title-english');
if (countryTitle) {
  const fitTitle = () => {
    countryTitle.removeAttribute('data-wrap');
    if (query.matches && countryTitle.scrollWidth > countryTitle.clientWidth + 1)
      countryTitle.setAttribute('data-wrap', '');
  };
  new ResizeObserver(fitTitle).observe(countryTitle.closest('h1'));
  new MutationObserver(fitTitle).observe(countryTitle, {childList:true,characterData:true,subtree:true});
  document.fonts?.ready.then(fitTitle);
}
// Three or more levels do not fit beside the breadcrumb on a phone: the toggle shows
// the current level, and tapping it opens the system picker over that button. (Keyboard
// focus on the button itself still lists every level vertically.)
const levelToggle = document.querySelector('.map-mode');
const levels = () => [...levelToggle.querySelectorAll('button')].filter(b => b.id !== 'mode-lock' && !b.hidden);
const levelPicker = document.createElement('select');
levelPicker.className = 'level-picker'; levelPicker.tabIndex = -1; levelPicker.setAttribute('aria-hidden', 'true');
levelPicker.addEventListener('change', () => {
  const button = document.getElementById(levelPicker.value);
  if (!button || button.getAttribute('aria-pressed') === 'true') return;
  // An open list lets the click through to the level's own handler.
  levelToggle.setAttribute('data-open', ''); button.click();
});
let pickerKey = '';
function syncLevels() {
  if (!levelToggle) return;
  const count = levels().length;
  const collapse = query.matches && count > 1 && (count > 2 || root.clientWidth < 360 ||
    selected() || !document.getElementById('map-view')?.hidden);
  levelToggle.toggleAttribute('data-collapsed-levels', collapse);
  if (!collapse) { levelToggle.removeAttribute('data-open'); levelPicker.remove(); pickerKey = ''; return; }
  const list = levels(), current = list.find(b => b.getAttribute('aria-pressed') === 'true');
  // Rebuilding only on a real change keeps the picker's own edits from re-triggering the observer.
  const key = list.map(b => b.id + '=' + b.textContent.trim()).join('|');
  if (key !== pickerKey) { pickerKey = key; levelPicker.replaceChildren(...list.map(b => new Option(b.textContent.trim(), b.id))); }
  if (levelPicker.parentElement !== levelToggle) levelToggle.append(levelPicker);
  if (current) {
    levelPicker.value = current.id;
    Object.assign(levelPicker.style, {left: current.offsetLeft + 'px', top: current.offsetTop + 'px', width: current.offsetWidth + 'px', height: current.offsetHeight + 'px'});
  }
  const hide = !current || levelToggle.hasAttribute('data-open');
  if (levelPicker.hidden !== hide) levelPicker.hidden = hide;
}
document.addEventListener('click', event => {
  const button = event.target.closest?.('.map-mode[data-collapsed-levels] button');
  if (!button || button.id === 'mode-lock') return;
  if (levelToggle.hasAttribute('data-open')) { levelToggle.removeAttribute('data-open'); return; }
  event.preventDefault(); event.stopPropagation();
  levelToggle.setAttribute('data-open', '');
}, true);
document.addEventListener('pointerdown', event => { if (levelToggle?.hasAttribute('data-open') && !event.target.closest('.map-mode')) levelToggle.removeAttribute('data-open'); });
if (levelToggle) new MutationObserver(syncLevels).observe(document.getElementById('map-selection')||levelToggle, {subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['hidden', 'aria-pressed', 'data-open']});
// The native select tracks the actual target, including font and width changes.
new ResizeObserver(() => {
  syncLevels();
  if (query.matches && !drag) fitControls(parseFloat(root.style.getPropertyValue('--sheet-height')) || 0);
}).observe(document.querySelector('.map-top'));
if (crumb) new MutationObserver(syncLevels).observe(crumb,{attributes:true,attributeFilter:['hidden']});
query.addEventListener('change', syncLevels);
syncLevels();

addEventListener('resize', () => { placeBelowHeader(); syncLevels(); fitKeyboard(); apply(state); });

// Both focus zoom and the keyboard shrink visualViewport. Only the keyboard
// removes height once the browser scale is factored out.
const viewport = globalThis.visualViewport;
const pageZoomed = () => (viewport?.scale || 1) > 1.01;
function restorePagePosition() {
  if (query.matches && !pageZoomed() && (scrollX || scrollY)) scrollTo(0, 0);
}
function fitKeyboard() {
  root.toggleAttribute('data-page-zoomed', pageZoomed());
  const editing = document.activeElement?.matches('aside.sidebar :is(input,textarea,[contenteditable=true])');
  const next = query.matches && viewport && editing
    ? Math.round(screenHeight() - viewport.height * (viewport.scale || 1)) : 0;
  // Small differences are browser toolbars settling, not a keyboard.
  const open = next > 120 ? next : 0;
  restorePagePosition();
  if (open === keyboard) return;
  keyboard = open;
  root.style.setProperty('--keyboard-inset', open + 'px');
  root.toggleAttribute('data-keyboard', open > 0);
  apply(state);
  dispatchEvent(new CustomEvent('atlas-keyboard', {detail: {open: open > 0}}));
}
viewport?.addEventListener('resize', fitKeyboard);
viewport?.addEventListener('scroll', fitKeyboard);
addEventListener('scroll', restorePagePosition);
addEventListener('pageshow', fitKeyboard);
for (const type of ['focusin', 'focusout']) {
  document.addEventListener(type, () => requestAnimationFrame(fitKeyboard));
}
query.addEventListener('change', () => {
  if (!query.matches) endSearch(false);
  fitKeyboard();
  if (query.matches) apply(state);
  else { drag = null; delete root.dataset.sheetDragging; delete root.dataset.sheet; delete root.dataset.controls; root.style.removeProperty('--sheet-height'); placeHistoricalControl(); }
});
fitKeyboard();
if (query.matches) apply('peek');

// Camera flights keep the selected region above the half-open sheet.
export function navigationInset() { return query.matches ? heights().half + 16 : 0; }
// Fit the available map, with the panel height the navigation will reveal.
export function navigationPadding({selection=false}={}) {
  if (!query.matches) return null;
  const map = document.getElementById('map').getBoundingClientRect();
  const header = document.querySelector('.site-header').getBoundingClientRect(); // empty while a quiz hides it
  const controls = document.querySelector('.map-top')?.getBoundingClientRect();
  const top = Math.max(header.bottom, controls?.bottom || 0) - map.top + 18;
  const bottom = heights()[selection ? 'half' : 'peek'] + 22;
  const left = header.width ? Math.max(18, header.left - map.left + 6) : 18, right = header.width ? Math.max(18, map.right - header.right + 6) : 18;
  // A very short map needs an extra inset for the horizontal tool row.
  // Flights can start before the sheet settles, so use the target height.
  const row = map.width < 540 && map.height - bottom - top < 124 ? 46 : 0;
  const inset = Math.min(bottom + row, map.height*.64);
  return {left, right, top:Math.max(0,Math.min(top,map.height-inset-40)), bottom:inset};
}
export function expand(){if(query.matches)apply('half');}
// The strip of map left between the top controls and the sheet (with any keyboard under it),
// as top and bottom insets of the full-screen map.
export function mapArea(){
 if(!query.matches)return null;
 const header=document.querySelector('.site-header'),top=header?.getClientRects().length?header:document.querySelector('.map-top');
 return {top:Math.round((top?.getBoundingClientRect().bottom??0)+8),bottom:Math.round(keyboard+parseFloat(root.style.getPropertyValue('--sheet-height')||0))};
}

// A map quiz can make room for its inset maps while its question stays over the map.
export async function collapse(){
 if(!query.matches||state==='peek')return;
 apply('peek');
 if(!(globalThis.AtlasSettings?.prefersReducedMotion?.()??matchMedia('(prefers-reduced-motion: reduce)').matches))await new Promise(resolve=>setTimeout(resolve,300));
}

// Prevent accidental UI pinch at normal scale, but never trap an enlarged page.
// Touch.target keeps the gesture's starting surface even if a finger moves elsewhere.
const mapCanvasTouch = target => !!target?.closest?.('#map canvas.maplibregl-canvas');
let screenTouches = 0, uiPinch = false;
function guardPagePinch(event) {
  screenTouches = event.touches.length;
  if (screenTouches < 2) { uiPinch = false; return; }
  uiPinch = ![...event.touches].every(touch => mapCanvasTouch(touch.target));
  if (uiPinch && !pageZoomed() && event.cancelable) event.preventDefault();
}
for (const type of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) {
  document.addEventListener(type, guardPagePinch, {capture: true, passive: false});
}
// Safari also emits GestureEvents. Desktop trackpad gestures keep their existing behavior.
for (const type of ['gesturestart', 'gesturechange']) {
  document.addEventListener(type, event => {
    if (pageZoomed() || (!matchMedia('(any-pointer: coarse)').matches && !screenTouches)) return;
    if ((uiPinch || !mapCanvasTouch(event.target)) && event.cancelable) event.preventDefault();
  }, {capture: true, passive: false});
}
