import {
  getLang,
  setLang,
  initLang,
  t,
  getWeekdayName,
  getMonthLabel,
  getServiceLabel,
  getServiceShortName,
  getServiceDesc,
  getLangToggleLabel,
} from './i18n.js';

const GB = 1024 ** 3;
const $ = (id) => document.getElementById(id);

const HEAT_PALETTES = {
  Blue: ['#1a1f28', '#17345e', '#1f539e', '#2f7df0', '#69a8ff'],
  Green: ['#1a1f28', '#133d27', '#1c663b', '#279e54', '#52d681'],
  Teal: ['#1a1f28', '#133e42', '#1a6f73', '#23a6a8', '#5cd6d1'],
  Purple: ['#1a1f28', '#3c2b5c', '#5e4096', '#865fd1', '#b492f0'],
  Pink: ['#1a1f28', '#52293c', '#8b3b5d', '#cc5e87', '#ee97b6'],
  Orange: ['#1a1f28', '#573619', '#94571c', '#d48631', '#f3ba69'],
  Monochrome: ['#1a1f28', '#39404d', '#626b7b', '#939dac', '#cfd6e2'],
};
const HEAT_LIGHT_PALETTES = {
  Blue: ['#ebedf2', '#cfe2ff', '#8ab8fc', '#3b82f6', '#1d4ed8'],
  Green: ['#ebedf2', '#ccefd9', '#7ad99f', '#22a559', '#15713b'],
  Teal: ['#ebedf2', '#cbeeed', '#74d1cf', '#1f9ea1', '#11696e'],
  Purple: ['#ebedf2', '#e2d7fa', '#b79cf4', '#7e56d9', '#522fa8'],
  Pink: ['#ebedf2', '#f9d5e2', '#ec9ab8', '#d24d7f', '#9a2856'],
  Orange: ['#ebedf2', '#fde2c4', '#f4b572', '#d97724', '#9a4a10'],
  Monochrome: ['#ebedf2', '#cfd5df', '#9aa3b2', '#5f6b7c', '#242c38'],
};

/* Crisp SVG Icons aligned 1:1 with Token Usage */
const ICON_SUN = '<svg aria-hidden="true" class="btn-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="3"/><path d="M8 1.5v1.3M8 13.2v1.3M1.5 8h1.3M13.2 8h1.3M3.4 3.4l.9.9M11.7 11.7l.9.9M12.6 3.4l-.9.9M4.3 11.7l-.9.9"/></svg>';
const ICON_MOON = '<svg aria-hidden="true" class="btn-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M13.2 10.2A5.5 5.5 0 0 1 5.8 2.8a5.5 5.5 0 1 0 7.4 7.4Z"/></svg>';
const ICON_PAUSE = '<svg aria-hidden="true" class="btn-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M5.5 3.5v9M10.5 3.5v9"/></svg>';
const ICON_PLAY = '<svg aria-hidden="true" class="btn-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 3.5 12.5 8 5 12.5V3.5Z"/></svg>';
const ICON_CHEVRON = '<svg aria-hidden="true" class="ui-chevron" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 4.5 6 7.5l3-3"/></svg>';
const ICON_MENU_CHECK = '<svg aria-hidden="true" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M2.8 7.4 5.7 10.3 11.4 4.2"/></svg>';

const THEME_KEY = 'kata_cloud_monitor_theme';
const LEGACY_THEME_KEY = 'aliyun_dash_theme';
const reducedMotion = () => Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

function safeStorageGet(key, fallback = null) {
  try {
    const val = localStorage.getItem(key);
    return val === null ? fallback : val;
  } catch {
    return fallback;
  }
}

function safeStorageSet(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* ignore storage failures */
  }
}

/* App state */
let state = null;
let connectionStatus = 'live'; // 'live' | 'paused' | 'error'
let chartMode = 'live';
let chartView = safeStorageGet('kata_cloud_monitor_chart_view') || safeStorageGet('aliyun_dash_chart_view') || 'service';
if (chartView !== 'service' && chartView !== 'txrx') chartView = 'service';
let svcRange = 'today';
let paused = false;
let hoverIndex = -1;
let lastRenderedPoints = [];
let lastPadL = 74;
let lastPadR = 24;

let heatYear = 'recent';
let heatView = safeStorageGet('kata_cloud_monitor_heat_view') || safeStorageGet('aliyun_dash_heat_view') || '2d';
if (heatView !== '2d' && heatView !== '3d') heatView = '2d';
let heatColor = safeStorageGet('kata_cloud_monitor_heat_color') || safeStorageGet('aliyun_dash_heat_color') || 'Blue';
if (!Object.prototype.hasOwnProperty.call(HEAT_PALETTES, heatColor)) heatColor = 'Blue';
let selectedDay = null;
let lastHeatSignature = '';
let lastHeatScrollKey = '';
let lastHeatYearKey = '';
let lastHeat3dKey = '';
let heatDayMap = new Map();

/* Motion & animation states */
let hasEntered = false;
let themeTransitionTimer = 0;
let indicatorSnapRaf = 0;
const pendingSnapIndicators = new Set();
const numAnims = new Map();
let chartAnimRaf = 0;
let chartAnimProgress = 1;
let lastChartAnimKey = '';
let chartTipRaf = 0;
let heatTipRaf = 0;
let lastChartTipPos = { x: 0, y: 0 };
let lastHeatTipPos = { x: 0, y: 0 };
let lastShareBarKeys = '';

/* 3D Heatmap Camera & Interaction State */
const HEAT3D_DEFAULT = { yaw: 22, pitch: 30, dist: 800, tx: 0, ty: 0 };
const HEAT3D_MIN_DIST = 240, HEAT3D_MAX_DIST = 1280;
const HEAT3D_MIN_PITCH = 10, HEAT3D_MAX_PITCH = 82;
const heat3dCam = { ...HEAT3D_DEFAULT };
const heat3dPointers = new Map();
let heat3dRaf = 0;
let heat3dDrawRaf = 0;
let heat3dMotionRaf = 0;
let heat3dScene = null;
let heat3dDrag = null;
let heat3dPinch = null;
let lastHeat3dTap = null;
let suppressHeat3dClick = false;
let suppressHeat3dDblclick = false;
let suppressHeat3dMenu = false;

/* Custom .ui-select popover state */
let openPopoverKind = '';
let popoverOpenRaf = 0;
let popoverOpenedScrollX = 0;
let popoverOpenedScrollY = 0;
const customSelectMap = new Map();
let activeSelectEntry = null;
let activeSelectOptionBtns = [];
let activeSelectHighlightIdx = -1;
let selectTypeaheadBuf = '';
let selectTypeaheadTimer = 0;

const htmlEl = document.documentElement;
const langBtn = $('langBtn');
const themeBtn = $('themeBtn');
const pauseBtn = $('pauseBtn');
const refreshBtn = $('refreshBtn');
const heatYearEl = $('heatYear');
const heatColorEl = $('heatColor');
const livePill = $('livePill');
heatColorEl.value = heatColor;

/* --- Rolling KPI number animation --- */
function animateNumber(id, target, format, { key = '', duration = 380 } = {}) {
  const el = $(id);
  if (!el) return;
  const prev = numAnims.get(id);
  if (prev && prev.raf) cancelAnimationFrame(prev.raf);
  if (target === null || !Number.isFinite(target)) {
    numAnims.delete(id);
    el.textContent = '--';
    return;
  }
  if (duration <= 0 || reducedMotion() || (prev && prev.target === target && prev.key === key && !prev.raf) || (!prev && target === 0)) {
    numAnims.set(id, { raf: 0, current: target, target, key });
    el.textContent = format(target, target);
    return;
  }
  const from = (prev && prev.key === key) ? prev.current : 0;
  if (Math.abs(from - target) < 1e-9) {
    numAnims.set(id, { raf: 0, current: target, target, key });
    el.textContent = format(target, target);
    return;
  }
  const start = performance.now();
  const entry = { raf: 0, current: from, target, key };
  const step = (now) => {
    const p = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - p, 3);
    entry.current = p >= 1 ? target : from + (target - from) * eased;
    el.textContent = format(entry.current, target);
    if (p < 1) entry.raf = requestAnimationFrame(step);
    else entry.raf = 0;
  };
  numAnims.set(id, entry);
  entry.raf = requestAnimationFrame(step);
}

/* --- Sliding Segmented Pill Indicators --- */
function releaseSnappedIndicators() {
  indicatorSnapRaf = 0;
  for (const el of pendingSnapIndicators) el.classList.remove('no-transition');
  pendingSnapIndicators.clear();
}

function syncIndicators(items) {
  const plans = [];
  for (const { container, selector, immediate } of items) {
    if (!container) continue;
    const active = container.querySelector(selector);
    const indicator = container.querySelector('.seg-indicator');
    if (!active || active.offsetWidth === 0) {
      plans.push({ container, indicator, visible: false });
      continue;
    }
    plans.push({
      container,
      indicator,
      visible: true,
      width: active.offsetWidth,
      height: active.offsetHeight,
      left: active.offsetLeft,
      top: active.offsetTop,
      hasIndicator: container.classList.contains('has-indicator'),
      immediate,
    });
  }

  const rMotion = reducedMotion();
  let anySnapped = false;
  for (const plan of plans) {
    const { container } = plan;
    if (!plan.visible) {
      container.classList.remove('has-indicator');
      if (plan.indicator) plan.indicator.style.opacity = '0';
      continue;
    }
    let indicator = plan.indicator;
    const created = !indicator;
    if (!indicator) {
      indicator = document.createElement('span');
      indicator.className = 'seg-indicator';
      indicator.setAttribute('aria-hidden', 'true');
      container.prepend(indicator);
    }
    const snap = Boolean(plan.immediate || created || rMotion || !plan.hasIndicator);
    if (snap) {
      indicator.classList.add('no-transition');
      pendingSnapIndicators.add(indicator);
      anySnapped = true;
    } else {
      pendingSnapIndicators.delete(indicator);
      indicator.classList.remove('no-transition');
    }
    indicator.style.width = plan.width + 'px';
    indicator.style.height = plan.height + 'px';
    indicator.style.transform = `translate3d(${plan.left}px, ${plan.top}px, 0)`;
    indicator.style.opacity = '1';
    container.classList.add('has-indicator');
  }
  if (anySnapped && !indicatorSnapRaf) {
    indicatorSnapRaf = requestAnimationFrame(() => {
      indicatorSnapRaf = requestAnimationFrame(releaseSnappedIndicators);
    });
  }
}

function syncSegmented(container, immediate = false) {
  syncIndicators([{ container, selector: '.seg-btn.active', immediate }]);
}

function syncAllIndicators(immediate = false) {
  const items = [];
  document.querySelectorAll('.segmented').forEach((seg) => {
    items.push({ container: seg, selector: '.seg-btn.active', immediate });
  });
  syncIndicators(items);
}

/* --- Staggered Initial Panel Entrance --- */
function triggerInitialEntrance() {
  if (hasEntered) return;
  hasEntered = true;
  if (reducedMotion()) return;
  const targets = [
    $('kpiPanel'),
    $('heatPanel'),
    $('chartPanel'),
    $('servicesPanel'),
    $('peersPanel'),
  ].filter(Boolean);
  targets.forEach((el, idx) => {
    el.style.setProperty('--enter-delay', (idx * 35) + 'ms');
    el.classList.add('anim-enter');
    el.addEventListener('animationend', () => {
      el.classList.remove('anim-enter');
      el.style.removeProperty('--enter-delay');
    }, { once: true });
  });
}

/* --- Custom Portaled .ui-select --- */
function paletteSwatchColor(name) {
  const isLight = htmlEl.getAttribute('data-theme') === 'light';
  const pal = (isLight ? HEAT_LIGHT_PALETTES : HEAT_PALETTES)[name];
  return pal ? pal[3] : '';
}

function positionFloatingPopover(triggerEl, menuEl, { align = 'start', minWidth = 0, maxWidth = 340, preferredMaxHeight = 320, gap = 6 } = {}) {
  if (!triggerEl || !menuEl) return;
  if (popoverOpenRaf) { cancelAnimationFrame(popoverOpenRaf); popoverOpenRaf = 0; }
  popoverOpenedScrollX = window.scrollX;
  popoverOpenedScrollY = window.scrollY;
  menuEl.classList.remove('is-open', 'is-above');
  menuEl.style.minWidth = '';
  menuEl.style.maxWidth = '';
  menuEl.style.maxHeight = '';
  menuEl.hidden = false;

  const tRect = triggerEl.getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const margin = 8;
  const clampedMaxW = Math.max(120, Math.min(maxWidth, vw - margin * 2));
  const clampedMinW = Math.min(clampedMaxW, Math.max(tRect.width, minWidth));
  menuEl.style.minWidth = Math.round(clampedMinW) + 'px';
  menuEl.style.maxWidth = Math.round(clampedMaxW) + 'px';

  const spaceBelow = vh - tRect.bottom - gap - margin;
  const spaceAbove = tRect.top - gap - margin;
  const capH = Math.min(preferredMaxHeight, Math.floor(vh * 0.55));
  const naturalH = menuEl.scrollHeight;
  const placeAbove = !(spaceBelow >= Math.min(naturalH, capH) || spaceBelow >= spaceAbove);
  const availH = Math.max(100, placeAbove ? spaceAbove : spaceBelow);
  menuEl.style.maxHeight = Math.round(Math.min(capH, availH)) + 'px';

  const mRect = menuEl.getBoundingClientRect();
  const top = placeAbove
    ? Math.max(margin, tRect.top - gap - mRect.height)
    : Math.min(vh - margin - mRect.height, tRect.bottom + gap);
  let left = align === 'end' ? (tRect.right - mRect.width) : tRect.left;
  left = Math.max(margin, Math.min(left, vw - margin - mRect.width));

  menuEl.style.left = Math.round(left) + 'px';
  menuEl.style.top = Math.round(top) + 'px';
  menuEl.classList.toggle('is-above', placeAbove);

  if (reducedMotion()) {
    menuEl.classList.add('is-open');
  } else {
    popoverOpenRaf = requestAnimationFrame(() => {
      popoverOpenRaf = 0;
      if (!menuEl.hidden) menuEl.classList.add('is-open');
    });
  }
}

function closeCustomSelect({ restoreFocus = false } = {}) {
  if (openPopoverKind !== 'select') return;
  if (popoverOpenRaf) { cancelAnimationFrame(popoverOpenRaf); popoverOpenRaf = 0; }
  clearTimeout(selectTypeaheadTimer);
  selectTypeaheadBuf = '';
  const menuEl = $('ui-select-menu');
  if (menuEl) {
    menuEl.classList.remove('is-open', 'is-above');
    menuEl.hidden = true;
    menuEl.innerHTML = '';
  }
  const entry = activeSelectEntry;
  if (entry) {
    entry.trigger.classList.remove('is-open');
    entry.trigger.setAttribute('aria-expanded', 'false');
    entry.trigger.removeAttribute('aria-activedescendant');
  }
  activeSelectEntry = null;
  activeSelectOptionBtns = [];
  activeSelectHighlightIdx = -1;
  openPopoverKind = '';
  if (restoreFocus && entry && entry.trigger && entry.trigger.isConnected) {
    entry.trigger.focus({ preventScroll: true });
  }
}

function buildCustomSelectMenuHtml(selectEl) {
  const isColor = selectEl.id === 'heatColor';
  const curVal = selectEl.value;
  let html = '';
  let optIdx = 0;
  for (const child of selectEl.children) {
    if (child.hidden || child.tagName !== 'OPTION') continue;
    const val = child.value;
    const selected = val === curVal;
    const label = child.textContent.trim();
    const swatch = isColor ? paletteSwatchColor(val) : '';
    const swatchHtml = swatch ? `<i class="ui-select-swatch" style="background:${swatch}" aria-hidden="true"></i>` : '';
    const id = `ui-select-opt-${optIdx++}`;
    html += `<button type="button" class="ui-select-option${selected ? ' is-selected' : ''}" id="${id}" role="option" aria-selected="${selected}" data-select-value="${escapeHtml(val)}" tabindex="-1"${child.disabled ? ' disabled' : ''}>`
      + swatchHtml
      + `<span class="ui-select-option-label">${escapeHtml(label)}</span>`
      + `<span class="ui-select-check" aria-hidden="true">${selected ? ICON_MENU_CHECK : ''}</span>`
      + `</button>`;
  }
  return html;
}

function setSelectHighlight(idx, { scroll = true } = {}) {
  const total = activeSelectOptionBtns.length;
  if (!total || !activeSelectEntry) return;
  const clamped = Math.max(0, Math.min(total - 1, idx));
  if (activeSelectHighlightIdx >= 0 && activeSelectOptionBtns[activeSelectHighlightIdx]) {
    activeSelectOptionBtns[activeSelectHighlightIdx].classList.remove('is-highlighted');
  }
  activeSelectHighlightIdx = clamped;
  const btn = activeSelectOptionBtns[clamped];
  if (!btn) return;
  btn.classList.add('is-highlighted');
  activeSelectEntry.trigger.setAttribute('aria-activedescendant', btn.id);
  if (scroll) {
    const menuEl = $('ui-select-menu');
    if (menuEl && menuEl.scrollHeight > menuEl.clientHeight) {
      const top = btn.offsetTop;
      const bottom = top + btn.offsetHeight;
      if (top < menuEl.scrollTop) menuEl.scrollTop = Math.max(0, top - 4);
      else if (bottom > menuEl.scrollTop + menuEl.clientHeight) menuEl.scrollTop = bottom - menuEl.clientHeight + 4;
    }
  }
}

function openCustomSelect(entry, initialFocusMode = 'selected') {
  if (!entry || entry.select.disabled) return;
  const menuEl = $('ui-select-menu');
  if (!menuEl) return;
  closeCustomSelect({ restoreFocus: false });
  hideTooltip($('chartTip'), 'chart');
  hideTooltip($('heatTip'), 'heat');

  menuEl.innerHTML = buildCustomSelectMenuHtml(entry.select);
  activeSelectOptionBtns = [...menuEl.querySelectorAll('.ui-select-option:not(:disabled)')];
  if (activeSelectOptionBtns.length === 0) {
    menuEl.innerHTML = '';
    return;
  }

  openPopoverKind = 'select';
  activeSelectEntry = entry;
  activeSelectHighlightIdx = -1;
  entry.trigger.classList.add('is-open');
  entry.trigger.setAttribute('aria-expanded', 'true');

  const minWidth = entry.select.id === 'heatColor' ? 132 : 112;
  positionFloatingPopover(entry.trigger, menuEl, {
    align: 'start',
    minWidth,
    maxWidth: 260,
    preferredMaxHeight: 300,
  });

  let initIdx = 0;
  if (initialFocusMode === 'last') {
    initIdx = activeSelectOptionBtns.length - 1;
  } else if (initialFocusMode === 'selected') {
    const selIdx = activeSelectOptionBtns.findIndex((b) => b.classList.contains('is-selected'));
    initIdx = selIdx >= 0 ? selIdx : 0;
  }
  setSelectHighlight(initIdx, { scroll: true });
  entry.trigger.focus({ preventScroll: true });
}

function commitCustomSelectValue(value) {
  const entry = activeSelectEntry;
  if (!entry) return;
  const changed = entry.select.value !== value;
  entry.select.value = value;
  syncCustomSelect(entry.select);
  closeCustomSelect({ restoreFocus: true });
  if (changed) {
    entry.select.dispatchEvent(new Event('change', { bubbles: true }));
  }
}

function enhanceSelect(selectEl) {
  if (!selectEl || !selectEl.parentNode || customSelectMap.has(selectEl)) return;
  const wrapper = document.createElement('span');
  wrapper.className = 'ui-select';
  if (selectEl.id) wrapper.dataset.uiSelectFor = selectEl.id;

  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'ui-select-trigger';
  trigger.setAttribute('role', 'combobox');
  trigger.setAttribute('aria-haspopup', 'listbox');
  trigger.setAttribute('aria-expanded', 'false');
  trigger.setAttribute('aria-controls', 'ui-select-menu');
  if (selectEl.id) trigger.dataset.selectFor = selectEl.id;

  let swatchEl = null;
  if (selectEl.id === 'heatColor') {
    swatchEl = document.createElement('i');
    swatchEl.className = 'ui-select-swatch';
    swatchEl.setAttribute('aria-hidden', 'true');
    trigger.appendChild(swatchEl);
  }
  const valueEl = document.createElement('span');
  valueEl.className = 'ui-select-value';
  trigger.appendChild(valueEl);
  trigger.insertAdjacentHTML('beforeend', ICON_CHEVRON);

  selectEl.parentNode.insertBefore(wrapper, selectEl);
  wrapper.appendChild(trigger);
  wrapper.appendChild(selectEl);

  selectEl.classList.add('ui-select-native');
  selectEl.tabIndex = -1;
  selectEl.setAttribute('aria-hidden', 'true');

  customSelectMap.set(selectEl, { select: selectEl, wrapper, trigger, swatchEl, valueEl });
  syncCustomSelect(selectEl);
}

function syncCustomSelect(selectEl) {
  if (!selectEl) return;
  const entry = customSelectMap.get(selectEl);
  if (!entry) return;
  const opts = [...selectEl.options];
  const selectedOpt = opts.find((o) => o.value === selectEl.value && !o.hidden)
    || opts.find((o) => o.selected && !o.hidden)
    || opts.find((o) => !o.hidden);
  const label = selectedOpt ? selectedOpt.textContent.trim() : '';
  if (entry.valueEl.textContent !== label) entry.valueEl.textContent = label;
  entry.trigger.title = label;
  entry.trigger.disabled = Boolean(selectEl.disabled);
  const ariaLabel = selectEl.getAttribute('aria-label');
  if (ariaLabel) entry.trigger.setAttribute('aria-label', ariaLabel);
  if (entry.swatchEl) {
    const swatch = paletteSwatchColor(selectEl.value);
    entry.swatchEl.style.backgroundColor = swatch || 'transparent';
    entry.swatchEl.hidden = !swatch;
  }
  if (openPopoverKind === 'select' && activeSelectEntry === entry) {
    const menuEl = $('ui-select-menu');
    if (menuEl) {
      menuEl.innerHTML = buildCustomSelectMenuHtml(selectEl);
      activeSelectOptionBtns = [...menuEl.querySelectorAll('.ui-select-option:not(:disabled)')];
      const selIdx = activeSelectOptionBtns.findIndex((b) => b.classList.contains('is-selected'));
      setSelectHighlight(selIdx >= 0 ? selIdx : 0, { scroll: false });
    }
  }
}

function syncAllCustomSelects() {
  for (const selectEl of customSelectMap.keys()) syncCustomSelect(selectEl);
}

/* --- Smooth Tooltip Show / Glide / Hide --- */
function showTooltip(tipEl, kind, x, y) {
  const isVisible = tipEl.classList.contains('is-visible');
  const posObj = kind === 'chart' ? lastChartTipPos : lastHeatTipPos;
  posObj.x = Math.round(x);
  posObj.y = Math.round(y);
  if (!isVisible) {
    if (kind === 'chart' && chartTipRaf) { cancelAnimationFrame(chartTipRaf); chartTipRaf = 0; }
    if (kind === 'heat' && heatTipRaf) { cancelAnimationFrame(heatTipRaf); heatTipRaf = 0; }
    if (reducedMotion()) {
      tipEl.classList.remove('no-glide');
      tipEl.style.transform = `translate3d(${posObj.x}px, ${posObj.y}px, 0)`;
      tipEl.classList.add('is-visible');
    } else {
      tipEl.classList.add('no-glide');
      tipEl.style.transform = `translate3d(${posObj.x}px, ${posObj.y + 5}px, 0)`;
      const rafId = requestAnimationFrame(() => {
        if (kind === 'chart') chartTipRaf = 0; else heatTipRaf = 0;
        tipEl.classList.remove('no-glide');
        tipEl.classList.add('is-visible');
        tipEl.style.transform = `translate3d(${posObj.x}px, ${posObj.y}px, 0)`;
      });
      if (kind === 'chart') chartTipRaf = rafId; else heatTipRaf = rafId;
    }
  } else {
    tipEl.style.transform = `translate3d(${posObj.x}px, ${posObj.y}px, 0)`;
  }
}

function hideTooltip(tipEl, kind) {
  if (!tipEl) return;
  if (kind === 'chart' && chartTipRaf) { cancelAnimationFrame(chartTipRaf); chartTipRaf = 0; }
  if (kind === 'heat' && heatTipRaf) { cancelAnimationFrame(heatTipRaf); heatTipRaf = 0; }
  tipEl.classList.remove('is-visible', 'no-glide');
}

/* --- Status Pill, Pause, Language & Theme Controls --- */
function renderConnectionStatus() {
  if (connectionStatus === 'error') {
    $('liveStatus').textContent = t('header.statusError');
    livePill.className = 'status-pill is-err';
  } else if (paused || connectionStatus === 'paused') {
    $('liveStatus').textContent = t('header.statusPaused');
    livePill.className = 'status-pill is-warn';
  } else {
    $('liveStatus').textContent = t('header.statusLive');
    livePill.className = 'status-pill';
  }
}

function renderPauseBtn() {
  pauseBtn.classList.toggle('is-paused', paused);
  pauseBtn.innerHTML = (paused ? ICON_PLAY : ICON_PAUSE) + `<span>${escapeHtml(t(paused ? 'header.resume' : 'header.pause'))}</span>`;
  pauseBtn.setAttribute('aria-pressed', String(paused));
}

function syncThemeBtn() {
  const theme = htmlEl.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
  themeBtn.innerHTML = theme === 'dark' ? ICON_SUN : ICON_MOON;
  const label = t(theme === 'dark' ? 'header.themeToLight' : 'header.themeToDark');
  themeBtn.setAttribute('aria-label', label);
  themeBtn.setAttribute('title', label);
}

function syncLangBtn() {
  langBtn.textContent = getLangToggleLabel();
  const title = t('header.langTitle');
  langBtn.setAttribute('title', title);
  langBtn.setAttribute('aria-label', title);
}

function applyStaticTranslations() {
  htmlEl.lang = getLang();
  const titleText = (state && state.title) ? state.title : t('header.defaultTitle');
  document.title = t('app.title', { title: titleText });

  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.dataset.i18n;
    if (key) el.textContent = t(key);
  });
  document.querySelectorAll('[data-i18n-title]').forEach((el) => {
    const key = el.dataset.i18nTitle;
    if (key) el.setAttribute('title', t(key));
  });
  document.querySelectorAll('[data-i18n-aria-label]').forEach((el) => {
    const key = el.dataset.i18nAriaLabel;
    if (key) el.setAttribute('aria-label', t(key));
  });

  syncLangBtn();
  syncThemeBtn();
  renderPauseBtn();
  renderConnectionStatus();

  const iface = (state && state.iface) || 'eth0';
  const etIface = (state && state.et_iface) || 'easytier0';
  const mbps = (state && state.bandwidth_limit_mbps) || 30;
  const nftTable = (state && state.nft_table) || 'cloud_traffic_acct';
  $('liveKpiTitle').textContent = t('kpi.liveTitle', { iface });
  $('bwCapTag').textContent = t('kpi.liveTag', { mbps });
  $('svcFootNote').innerHTML = t('svc.footnote', {
    table: escapeHtml(nftTable),
    iface: escapeHtml(iface),
    etIface: escapeHtml(etIface),
  });

  lastHeatYearKey = '';
  syncAllCustomSelects();
}

function applyTheme(theme, { animate = false } = {}) {
  const norm = theme === 'light' ? 'light' : 'dark';
  if (animate && !reducedMotion()) {
    htmlEl.classList.add('theme-transitioning');
    clearTimeout(themeTransitionTimer);
    themeTransitionTimer = setTimeout(() => htmlEl.classList.remove('theme-transitioning'), 220);
  }
  htmlEl.setAttribute('data-theme', norm);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', norm === 'light' ? '#f3f5f8' : '#0b0d10');
  safeStorageSet(THEME_KEY, norm);
  safeStorageSet(LEGACY_THEME_KEY, norm);
  syncThemeBtn();
  hideTooltip($('heatTip'), 'heat');
  hideTooltip($('chartTip'), 'chart');
  syncAllCustomSelects();
  if (state) {
    lastHeatSignature = '';
    if (heat3dScene) {
      heat3dScene.palette = (norm === 'light' ? HEAT_LIGHT_PALETTES : HEAT_PALETTES)[heatColor].slice();
      heat3dScene.shades = null;
      heat3dScene.lastCamKey = '';
      updateHeat3dSelectionStrokes();
      drawHeat3D();
    }
    renderHeat(state);
    drawChart(state, { animate: false });
  }
}

/* Initialize locale & theme immediately */
initLang();
const initialUrlTheme = new URLSearchParams(window.location.search || '').get('theme');
const initialTheme = (initialUrlTheme === 'light' || initialUrlTheme === 'dark')
  ? initialUrlTheme
  : (safeStorageGet(THEME_KEY) || safeStorageGet(LEGACY_THEME_KEY) || 'dark');
applyTheme(initialTheme, { animate: false });
applyStaticTranslations();

langBtn.addEventListener('click', () => {
  closeCustomSelect({ restoreFocus: false });
  hideTooltip($('heatTip'), 'heat');
  hideTooltip($('chartTip'), 'chart');
  const next = getLang() === 'zh-CN' ? 'en' : 'zh-CN';
  setLang(next, { persist: true });
  applyStaticTranslations();
  lastHeatSignature = '';
  if (state) {
    renderAll(state, { animateKpis: false });
  }
  syncAllIndicators(true);
});

themeBtn.addEventListener('click', () => {
  closeCustomSelect({ restoreFocus: false });
  applyTheme(htmlEl.getAttribute('data-theme') === 'dark' ? 'light' : 'dark', { animate: true });
});

/* --- Inputs & Formatters --- */
const priceInput = $('priceInput');
const budgetInput = $('budgetInput');
const savedPrice = safeStorageGet('kata_cloud_monitor_price_gb') ?? safeStorageGet('aliyun_price_gb');
const savedBudget = safeStorageGet('kata_cloud_monitor_budget_cny') ?? safeStorageGet('aliyun_budget_cny');
if (savedPrice !== null) priceInput.value = savedPrice;
if (savedBudget !== null) budgetInput.value = savedBudget;

function getPrice() { return Math.max(0, parseFloat(priceInput.value) || 0.8); }
function getBudget() { return Math.max(0.1, parseFloat(budgetInput.value) || 20); }
function cssVar(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); }

let userHasSavedPrice = savedPrice !== null;
let userHasSavedBudget = savedBudget !== null;
let serverDefaultsApplied = false;

priceInput.addEventListener('change', () => {
  userHasSavedPrice = true;
  safeStorageSet('kata_cloud_monitor_price_gb', priceInput.value);
  safeStorageSet('aliyun_price_gb', priceInput.value);
  lastHeatSignature = '';
  if (state) renderAll(state);
});
budgetInput.addEventListener('change', () => {
  userHasSavedBudget = true;
  safeStorageSet('kata_cloud_monitor_budget_cny', budgetInput.value);
  safeStorageSet('aliyun_budget_cny', budgetInput.value);
  if (state) renderAll(state);
});

function fmtBytes(b) {
  b = Number(b) || 0;
  if (b < 1024) return b.toFixed(0) + ' B';
  if (b < 1024 ** 2) return (b / 1024).toFixed(1) + ' KB';
  if (b < 1024 ** 3) return (b / 1024 ** 2).toFixed(2) + ' MB';
  return (b / 1024 ** 3).toFixed(3) + ' GB';
}

function fmtBytesForTarget(val, refTarget) {
  const ref = Math.max(Number(refTarget) || 0, Number(val) || 0);
  const v = Math.max(0, Number(val) || 0);
  if (ref < 1024) return v.toFixed(0) + ' B';
  if (ref < 1024 ** 2) return (v / 1024).toFixed(1) + ' KB';
  if (ref < 1024 ** 3) return (v / 1024 ** 2).toFixed(2) + ' MB';
  return (v / 1024 ** 3).toFixed(3) + ' GB';
}

function fmtBps(bps) {
  bps = Number(bps) || 0;
  if (bps < 1000) return bps.toFixed(0) + ' bps';
  if (bps < 1e6) return (bps / 1e3).toFixed(1) + ' Kbps';
  return (bps / 1e6).toFixed(2) + ' Mbps';
}

function fmtCost(bytes) {
  const cny = (Number(bytes) || 0) / GB * getPrice();
  if (bytes <= 0) return '¥0.00';
  if (cny < 0.01) return '¥' + cny.toFixed(4);
  return '¥' + cny.toFixed(2);
}

function fmtCostVal(cny, refCny) {
  const v = Math.max(0, Number(cny) || 0);
  const ref = Math.max(0, Number(refCny) || 0);
  if (ref <= 0) return '¥0.00';
  if (ref < 0.01) return '¥' + v.toFixed(4);
  return '¥' + v.toFixed(2);
}

function fmtUptime(sec) {
  sec = Math.max(0, Number(sec) || 0);
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (d > 0) return t('time.daysHours', { d, h });
  if (h > 0) return t('time.hoursMins', { h, m });
  return t('time.mins', { m });
}

function fmtDurationSec(sec) {
  sec = Math.max(0, Math.round(Number(sec) || 0));
  if (sec < 60) return t('dur.sec', { s: sec });
  const m = Math.round(sec / 60);
  if (m < 60) return t('dur.min', { m });
  const h = Math.floor(m / 60);
  const rm = m % 60;
  return rm > 0 ? t('dur.hoursMins', { h, m: rm }) : t('dur.hours', { h });
}

function fmtTime(ts) {
  return new Date(ts * 1000).toTimeString().slice(0, 8);
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function sumPublicBucket(bucket, meta) {
  let tx = 0, rx = 0;
  (meta || []).forEach((m) => {
    const it = (bucket || {})[m.id] || {};
    tx += Number(it.tx) || 0;
    rx += Number(it.rx) || 0;
  });
  return { tx, rx };
}

function shiftDateStr(dateStr, deltaDays) {
  const dt = new Date(dateStr + 'T12:00:00Z');
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

function getTodayStr(data) {
  if (data?.service_ledger?.day_key) return data.service_ledger.day_key;
  if (data?.now_str && data.now_str.length >= 10) return data.now_str.slice(0, 10);
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function buildDailyMap(data) {
  const map = new Map();
  const vn = data.vnstat || {};
  if (vn.ok && Array.isArray(vn.day_all)) {
    for (const item of vn.day_all) {
      if (!item || !item.date) continue;
      map.set(item.date, {
        date: item.date,
        tx: Number(item.tx) || 0,
        rx: Number(item.rx) || 0,
        vpcTx: 0,
        vpcRx: 0,
        source: 'vnstat',
        bucket: null,
      });
    }
  }
  const sl = data.service_ledger || {};
  const meta = sl.meta || [];
  if (sl.ok && sl.days && typeof sl.days === 'object') {
    for (const [dk, bucket] of Object.entries(sl.days)) {
      const pub = sumPublicBucket(bucket, meta);
      const vpc = (bucket && bucket['vpc-internal']) || { tx: 0, rx: 0 };
      map.set(dk, {
        date: dk,
        tx: pub.tx,
        rx: pub.rx,
        vpcTx: Number(vpc.tx) || 0,
        vpcRx: Number(vpc.rx) || 0,
        source: 'ledger',
        bucket,
      });
    }
  }
  return map;
}

function computeHeatDays(todayStr) {
  const start = heatYear === 'recent' ? shiftDateStr(todayStr, -364) : `${heatYear}-01-01`;
  const end = (heatYear === 'recent' || heatYear === todayStr.slice(0, 4)) ? todayStr : `${heatYear}-12-31`;
  const startDow = (new Date(start + 'T12:00:00Z').getUTCDay() + 6) % 7;
  const monday = shiftDateStr(start, -startDow);
  const totalDays = Math.ceil((Date.parse(end + 'T12:00:00Z') - Date.parse(monday + 'T12:00:00Z') + 86400000) / (7 * 86400000)) * 7;
  const days = Array.from({ length: totalDays }, (_, i) => shiftDateStr(monday, i));
  return { start, end, days };
}

/* --- 3D Isometric Heatmap Engine --- */
function shadeHex(hex, factor) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.max(0, Math.round(((n >> 16) & 255) * factor)));
  const g = Math.min(255, Math.max(0, Math.round(((n >> 8) & 255) * factor)));
  const b = Math.min(255, Math.max(0, Math.round((n & 255) * factor)));
  return `rgb(${r},${g},${b})`;
}

function normalizeYaw(deg) {
  return ((deg % 360) + 540) % 360 - 180;
}

function isHeat3dDefault() {
  return Math.abs(normalizeYaw(heat3dCam.yaw - HEAT3D_DEFAULT.yaw)) < 0.5
    && Math.abs(heat3dCam.pitch - HEAT3D_DEFAULT.pitch) < 0.5
    && Math.abs(heat3dCam.dist - HEAT3D_DEFAULT.dist) < 2
    && Math.abs(heat3dCam.tx - HEAT3D_DEFAULT.tx) < 1
    && Math.abs(heat3dCam.ty - HEAT3D_DEFAULT.ty) < 1;
}

function syncHeat3dControls() {
  const resetBtn = $('heat3dReset');
  if (resetBtn) resetBtn.disabled = isHeat3dDefault();
  const zoomInBtn = $('heat3dZoomIn');
  if (zoomInBtn) zoomInBtn.disabled = heat3dCam.dist <= HEAT3D_MIN_DIST + 1;
  const zoomOutBtn = $('heat3dZoomOut');
  if (zoomOutBtn) zoomOutBtn.disabled = heat3dCam.dist >= HEAT3D_MAX_DIST - 1;
}

function stopHeat3dMotion() {
  if (heat3dMotionRaf) { cancelAnimationFrame(heat3dMotionRaf); heat3dMotionRaf = 0; }
}

function reorderHeat3dBars(svg, baseEl, bars) {
  const n = bars.length;
  if (svg.childElementCount === 0) {
    const frag = document.createDocumentFragment();
    frag.appendChild(baseEl);
    for (let i = 0; i < n; i++) {
      bars[i].domIdx = i;
      frag.appendChild(bars[i].g);
    }
    svg.appendChild(frag);
    return;
  }
  if (svg.firstElementChild !== baseEl) svg.insertBefore(baseEl, svg.firstElementChild);

  let sorted = true;
  for (let i = 1; i < n; i++) {
    if (bars[i].domIdx < bars[i - 1].domIdx) { sorted = false; break; }
  }
  if (sorted) return;

  const tails = new Int32Array(n);
  const prev = new Int32Array(n);
  let lisLen = 0;
  for (let i = 0; i < n; i++) {
    const val = bars[i].domIdx;
    let lo = 0, hi = lisLen;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (bars[tails[mid]].domIdx < val) lo = mid + 1;
      else hi = mid;
    }
    prev[i] = lo > 0 ? tails[lo - 1] : -1;
    tails[lo] = i;
    if (lo === lisLen) lisLen++;
  }
  const inLis = new Uint8Array(n);
  for (let k = tails[lisLen - 1]; k !== -1; k = prev[k]) inLis[k] = 1;
  for (let i = n - 1; i >= 0; i--) {
    if (!inLis[i]) svg.insertBefore(bars[i].g, i + 1 < n ? bars[i + 1].g : null);
    bars[i].domIdx = i;
  }
}

function setBarFace(bar, pathEl, dKey, fKey, nextD, nextFill) {
  if (bar[dKey] !== nextD) {
    bar[dKey] = nextD;
    pathEl.setAttribute('d', nextD);
  }
  if (nextD && bar[fKey] !== nextFill) {
    bar[fKey] = nextFill;
    pathEl.setAttribute('fill', nextFill);
  }
}

function updateHeat3dSelectionStrokes() {
  if (!heat3dScene) return;
  const light = htmlEl.getAttribute('data-theme') === 'light';
  const selStroke = light ? '#1d4ed8' : '#dbeafe';
  const idleStroke = light ? 'rgba(15,23,42,0.12)' : 'rgba(255,255,255,0.06)';
  for (const bar of heat3dScene.bars) {
    const active = bar.date === selectedDay;
    bar.pTop.setAttribute('stroke', active ? selStroke : idleStroke);
    bar.pTop.setAttribute('stroke-width', active ? '1.35' : '0.4');
  }
}

function drawHeat3D() {
  if (!heat3dScene || heatView !== '3d') return;
  const svg = $('heat3d');
  const { bars, baseEl, palette, rx, ry, halfSize } = heat3dScene;
  const theme = htmlEl.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
  const vbW = 680, vbH = 248, cxMid = vbW / 2, cyMid = vbH / 2 + 4, focal = 720, tz = 22;
  const yawRad = heat3dCam.yaw * Math.PI / 180;
  const pitchRad = heat3dCam.pitch * Math.PI / 180;
  const cosY = Math.cos(yawRad), sinY = Math.sin(yawRad);
  const cosP = Math.cos(pitchRad), sinP = Math.sin(pitchRad);

  const camX = heat3dCam.tx + heat3dCam.dist * cosP * sinY;
  const camY = heat3dCam.ty + heat3dCam.dist * cosP * cosY;
  const camZ = tz + heat3dCam.dist * sinP;

  const rX = cosY, rY = -sinY;
  const uX = -sinP * sinY, uY = -sinP * cosY, uZ = cosP;
  const fX = -cosP * sinY, fY = -cosP * cosY, fZ = -sinP;

  const camKey = `${heat3dCam.yaw.toFixed(3)}|${heat3dCam.pitch.toFixed(3)}|${heat3dCam.dist.toFixed(2)}|${heat3dCam.tx.toFixed(2)}|${heat3dCam.ty.toFixed(2)}|${theme}`;
  const camChanged = camKey !== heat3dScene.lastCamKey;

  let shades = heat3dScene.shades;
  if (camChanged || !shades) {
    const lx = -0.40 * rX + 0.56 * uX - 0.72 * fX;
    const ly = -0.40 * rY + 0.56 * uY - 0.72 * fY;
    const lz = 0.56 * uZ - 0.72 * fZ;
    const light = theme === 'light';
    const shadeForDot = (d) => Math.max(0.58, Math.min(light ? 1.0 : 1.06, (light ? 0.80 : 0.76) + d * (light ? 0.18 : 0.24)));
    const mTop = shadeForDot(lz);
    const mPosX = shadeForDot(lx), mNegX = shadeForDot(-lx);
    const mPosY = shadeForDot(ly), mNegY = shadeForDot(-ly);
    shades = palette.map((hex) => [
      shadeHex(hex, mTop),
      shadeHex(hex, mPosX),
      shadeHex(hex, mNegX),
      shadeHex(hex, mPosY),
      shadeHex(hex, mNegY),
    ]);
    heat3dScene.shades = shades;
  }

  const projectPoint = (wx, wy, wz, clampNear = false) => {
    const dx = wx - camX, dy = wy - camY, dz = wz - camZ;
    let cz = dx * fX + dy * fY + dz * fZ;
    if (cz <= 15) {
      if (!clampNear) return null;
      cz = 15;
    }
    const cxp = dx * rX + dy * rY;
    const cyp = dx * uX + dy * uY + dz * uZ;
    const inv = focal / cz;
    return [cxMid + cxp * inv, cyMid - cyp * inv];
  };

  if (camChanged) {
    const bx0 = -rx - 8, bx1 = rx + 8, by0 = -ry - 8, by1 = ry + 8;
    const bp0 = projectPoint(bx0, by0, 0, true);
    const bp1 = projectPoint(bx1, by0, 0, true);
    const bp2 = projectPoint(bx1, by1, 0, true);
    const bp3 = projectPoint(bx0, by1, 0, true);
    const nextPoints = `${bp0[0].toFixed(1)},${bp0[1].toFixed(1)} ${bp1[0].toFixed(1)},${bp1[1].toFixed(1)} ${bp2[0].toFixed(1)},${bp2[1].toFixed(1)} ${bp3[0].toFixed(1)},${bp3[1].toFixed(1)}`;
    if (heat3dScene.basePoints !== nextPoints) {
      heat3dScene.basePoints = nextPoints;
      baseEl.setAttribute('points', nextPoints);
    }
    for (const bar of bars) {
      const dx = camX - bar.wx, dy = camY - bar.wy;
      bar.distSq = dx * dx + dy * dy;
    }
    bars.sort((a, b) => b.distSq - a.distSq);
    reorderHeat3dBars(svg, baseEl, bars);
  }

  for (const bar of bars) {
    const h = bar.curH;
    if (!camChanged && bar.lastDrawnH === h) continue;
    bar.lastDrawnH = h;

    const x0 = bar.wx - halfSize, x1 = bar.wx + halfSize;
    const y0 = bar.wy - halfSize, y1 = bar.wy + halfSize;

    const b00 = projectPoint(x0, y0, 0), b10 = projectPoint(x1, y0, 0);
    const b11 = projectPoint(x1, y1, 0), b01 = projectPoint(x0, y1, 0);
    const t00 = projectPoint(x0, y0, h), t10 = projectPoint(x1, y0, h);
    const t11 = projectPoint(x1, y1, h), t01 = projectPoint(x0, y1, h);

    if (!b00 || !b10 || !b11 || !b01 || !t00 || !t10 || !t11 || !t01) {
      if (!bar.hidden) { bar.hidden = true; bar.g.style.display = 'none'; }
      continue;
    }
    if (bar.hidden) { bar.hidden = false; bar.g.style.display = ''; }

    const [topFill, posXFill, negXFill, posYFill, negYFill] = shades[bar.level];

    if (camX > x1) {
      setBarFace(bar, bar.pX, 'dX', 'fX', `M${b10[0].toFixed(1)},${b10[1].toFixed(1)}L${b11[0].toFixed(1)},${b11[1].toFixed(1)}L${t11[0].toFixed(1)},${t11[1].toFixed(1)}L${t10[0].toFixed(1)},${t10[1].toFixed(1)}Z`, posXFill);
    } else if (camX < x0) {
      setBarFace(bar, bar.pX, 'dX', 'fX', `M${b01[0].toFixed(1)},${b01[1].toFixed(1)}L${b00[0].toFixed(1)},${b00[1].toFixed(1)}L${t00[0].toFixed(1)},${t00[1].toFixed(1)}L${t01[0].toFixed(1)},${t01[1].toFixed(1)}Z`, negXFill);
    } else {
      setBarFace(bar, bar.pX, 'dX', 'fX', '', '');
    }

    if (camY > y1) {
      setBarFace(bar, bar.pY, 'dY', 'fY', `M${b01[0].toFixed(1)},${b01[1].toFixed(1)}L${b11[0].toFixed(1)},${b11[1].toFixed(1)}L${t11[0].toFixed(1)},${t11[1].toFixed(1)}L${t01[0].toFixed(1)},${t01[1].toFixed(1)}Z`, posYFill);
    } else if (camY < y0) {
      setBarFace(bar, bar.pY, 'dY', 'fY', `M${b10[0].toFixed(1)},${b10[1].toFixed(1)}L${b00[0].toFixed(1)},${b00[1].toFixed(1)}L${t00[0].toFixed(1)},${t00[1].toFixed(1)}L${t10[0].toFixed(1)},${t10[1].toFixed(1)}Z`, negYFill);
    } else {
      setBarFace(bar, bar.pY, 'dY', 'fY', '', '');
    }

    if (camZ > h) {
      setBarFace(bar, bar.pTop, 'dTop', 'fTop', `M${t00[0].toFixed(1)},${t00[1].toFixed(1)}L${t10[0].toFixed(1)},${t10[1].toFixed(1)}L${t11[0].toFixed(1)},${t11[1].toFixed(1)}L${t01[0].toFixed(1)},${t01[1].toFixed(1)}Z`, topFill);
    } else {
      setBarFace(bar, bar.pTop, 'dTop', 'fTop', '', '');
    }
  }

  if (camChanged) {
    heat3dScene.lastCamKey = camKey;
    syncHeat3dControls();
  }
}

function requestHeat3dDraw() {
  if (heat3dDrawRaf) return;
  heat3dDrawRaf = requestAnimationFrame(() => {
    heat3dDrawRaf = 0;
    drawHeat3D();
  });
}

function animateHeat3dTo(target, duration = 280) {
  stopHeat3dMotion();
  const endYaw = target.yaw ?? heat3dCam.yaw;
  const endPitch = Math.max(HEAT3D_MIN_PITCH, Math.min(HEAT3D_MAX_PITCH, target.pitch ?? heat3dCam.pitch));
  const endDist = Math.max(HEAT3D_MIN_DIST, Math.min(HEAT3D_MAX_DIST, target.dist ?? heat3dCam.dist));
  const endTx = target.tx ?? heat3dCam.tx;
  const endTy = target.ty ?? heat3dCam.ty;
  if (reducedMotion()) {
    heat3dCam.yaw = normalizeYaw(endYaw);
    heat3dCam.pitch = endPitch;
    heat3dCam.dist = endDist;
    heat3dCam.tx = endTx;
    heat3dCam.ty = endTy;
    drawHeat3D();
    return;
  }
  const sYaw = heat3dCam.yaw, sPitch = heat3dCam.pitch, sDist = heat3dCam.dist, sTx = heat3dCam.tx, sTy = heat3dCam.ty;
  const dYaw = normalizeYaw(endYaw - sYaw), dPitch = endPitch - sPitch, dDist = endDist - sDist, dTx = endTx - sTx, dTy = endTy - sTy;
  const startTime = performance.now();
  const step = (now) => {
    const p = Math.min(1, (now - startTime) / duration);
    const eased = 1 - Math.pow(1 - p, 3);
    heat3dCam.yaw = p >= 1 ? normalizeYaw(endYaw) : normalizeYaw(sYaw + dYaw * eased);
    heat3dCam.pitch = p >= 1 ? endPitch : sPitch + dPitch * eased;
    heat3dCam.dist = p >= 1 ? endDist : sDist + dDist * eased;
    heat3dCam.tx = p >= 1 ? endTx : sTx + dTx * eased;
    heat3dCam.ty = p >= 1 ? endTy : sTy + dTy * eased;
    drawHeat3D();
    if (p < 1) heat3dMotionRaf = requestAnimationFrame(step);
    else heat3dMotionRaf = 0;
  };
  heat3dMotionRaf = requestAnimationFrame(step);
}

function resetHeat3dView() {
  if (isHeat3dDefault()) {
    stopHeat3dMotion();
    Object.assign(heat3dCam, HEAT3D_DEFAULT);
    drawHeat3D();
    return;
  }
  animateHeat3dTo(HEAT3D_DEFAULT, 320);
}

function zoomHeat3d(factor) {
  if (!heat3dScene || heatView !== '3d') return;
  const nextDist = Math.max(HEAT3D_MIN_DIST, Math.min(HEAT3D_MAX_DIST, heat3dCam.dist * factor));
  animateHeat3dTo({ dist: nextDist }, 220);
}

/* --- Heatmap Rendering (2D & 3D) --- */
function renderSelectedDayBar(data) {
  const bar = $('heatSelectedBar');
  const todayStr = getTodayStr(data);
  const day = selectedDay || todayStr;
  const rec = heatDayMap.get(day);
  const dow = getWeekdayName(new Date(day + 'T12:00:00Z').getUTCDay());
  if (!rec || (rec.tx <= 0 && rec.rx <= 0)) {
    bar.innerHTML = `
      <span><b>${escapeHtml(day)}</b> (${escapeHtml(dow)}) · ${escapeHtml(t('heat.dayNoRecord'))}</span>
      <span class="heat-selected-hint">${escapeHtml(day === todayStr ? t('heat.tagToday') : t('heat.tagClickHint'))}</span>
    `;
    return;
  }
  const tag = day === todayStr ? t('heat.tagToday') : (rec.source === 'ledger' ? t('heat.tagLedger') : t('heat.tagVnstat'));
  bar.innerHTML = `
    <span><b>${escapeHtml(day)}</b> (${escapeHtml(dow)}) · ${escapeHtml(t('heat.daySummary'))} <b>↑ ${fmtBytes(rec.tx)}</b><span class="cost-hi">${fmtCost(rec.tx)}</span> · ${escapeHtml(t('heat.dayInbound'))} ↓ ${fmtBytes(rec.rx)}</span>
    <span class="heat-selected-hint">${escapeHtml(tag)}</span>
  `;
}

function renderHeat(data) {
  const todayStr = getTodayStr(data);
  if (!selectedDay) selectedDay = todayStr;
  heatDayMap = buildDailyMap(data);

  const lang = getLang();
  const nowYear = todayStr.slice(0, 4);
  const yearSet = new Set([nowYear]);
  for (const dk of heatDayMap.keys()) yearSet.add(dk.slice(0, 4));
  const years = [...yearSet].sort().reverse();
  const yearKey = `${lang}|${years.join(',')}`;
  if (yearKey !== lastHeatYearKey) {
    lastHeatYearKey = yearKey;
    heatYearEl.innerHTML = `<option value="recent">${escapeHtml(t('heat.pastYear'))}</option>`
      + years.map((y) => `<option value="${escapeHtml(y)}">${escapeHtml(t('heat.yearOption', { year: y }))}</option>`).join('');
  }
  if (heatYear !== 'recent' && !yearSet.has(heatYear)) heatYear = 'recent';
  heatYearEl.value = heatYear;
  syncCustomSelect(heatYearEl);
  syncCustomSelect(heatColorEl);

  const theme = htmlEl.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
  const palette = (theme === 'light' ? HEAT_LIGHT_PALETTES : HEAT_PALETTES)[heatColor].slice();
  const { start, end, days } = computeHeatDays(todayStr);

  const is3d = heatView === '3d';
  if (!is3d) {
    if (heat3dRaf) { cancelAnimationFrame(heat3dRaf); heat3dRaf = 0; }
    if (heat3dDrawRaf) { cancelAnimationFrame(heat3dDrawRaf); heat3dDrawRaf = 0; }
    stopHeat3dMotion();
  }

  $('heatMonths').hidden = is3d;
  $('heatLayout').hidden = is3d;
  $('heat3d').toggleAttribute('hidden', !is3d);
  $('heat3dBar').toggleAttribute('hidden', !is3d);

  const sigParts = [lang, theme, heatView, heatColor, heatYear, selectedDay, start, end, getPrice().toFixed(2)];
  let peak = 0;
  let activeCount = 0;
  for (let i = 0; i < days.length; i++) {
    const dk = days[i];
    const outside = dk < start || dk > end;
    const rec = heatDayMap.get(dk);
    const tx = rec ? rec.tx : 0;
    if (!outside && tx > 0) {
      activeCount++;
      if (tx > peak) peak = tx;
      sigParts.push(`${dk}:${tx}:${rec.rx || 0}`);
    }
  }
  const sig = sigParts.join('|');

  $('heatActive').textContent = activeCount === 1
    ? t('heat.activeDaysOne')
    : t('heat.activeDays', { n: activeCount });
  $('heatRange').textContent = `${start} – ${end}`;
  $('palettePreview').innerHTML = palette.slice(1).map((c) => `<i style="background:${c}"></i>`).join('');
  $('heatScale').innerHTML = palette.map((c) => `<i style="background:${c}"></i>`).join('');
  renderSelectedDayBar(data);

  if (sig === lastHeatSignature) return;
  lastHeatSignature = sig;

  const weeks = days.length / 7;
  const svg3d = $('heat3d');

  if (!is3d) {
    heat3dScene = null;
    if (svg3d.childElementCount > 0) svg3d.replaceChildren();
    let monthsHtml = '';
    let prevMonth = '';
    const cells = new Array(days.length);
    for (let i = 0; i < days.length; i++) {
      const dk = days[i];
      const outside = dk < start || dk > end;
      const rec = heatDayMap.get(dk);
      const tx = rec ? rec.tx : 0;
      const level = tx > 0 ? Math.min(4, 1 + Math.floor(Math.sqrt(tx / (peak || 1)) * 3)) : 0;
      if (i % 7 === 0) {
        const ym = dk.slice(0, 7);
        const showLabel = ym !== prevMonth && (i > 0 || Number(dk.slice(8)) <= 7);
        monthsHtml += `<span>${showLabel ? escapeHtml(getMonthLabel(Number(dk.slice(5, 7)))) : ''}</span>`;
        prevMonth = ym;
      }
      const isSel = !outside && dk === selectedDay;
      const ariaText = t('heat.cellAria', { date: dk, tx: fmtBytes(tx), cost: fmtCost(tx) });
      cells[i] = `<button type="button" class="heat-cell${outside ? ' outside' : ''}${isSel ? ' selected' : ''}" style="background:${palette[level]}" data-day="${dk}" tabindex="${isSel ? 0 : -1}" aria-pressed="${isSel}" aria-label="${escapeHtml(ariaText)}"${outside ? ' disabled' : ''}></button>`;
    }

    const heatmapEl = $('heatmap');
    const monthsEl = $('heatMonths');
    heatmapEl.style.gridTemplateColumns = `repeat(${weeks}, minmax(7px, 1fr))`;
    monthsEl.style.gridTemplateColumns = `repeat(${weeks}, minmax(7px, 1fr))`;
    heatmapEl.innerHTML = cells.join('');
    monthsEl.innerHTML = monthsHtml;

    const scrollKey = `${heatYear}|${end}|2d`;
    if (scrollKey !== lastHeatScrollKey) {
      lastHeatScrollKey = scrollKey;
      requestAnimationFrame(() => {
        const scroller = $('heatScroll');
        if (scroller) scroller.scrollLeft = scroller.scrollWidth;
      });
    }
  } else {
    if (heat3dRaf) { cancelAnimationFrame(heat3dRaf); heat3dRaf = 0; }
    const heat3dKey = `${heatYear}|${heatColor}|3d`;
    const animate3d = heat3dKey !== lastHeat3dKey && !reducedMotion();
    lastHeat3dKey = heat3dKey;
    lastHeatScrollKey = '';

    if (heat3dScene && heat3dScene.start === start && heat3dScene.end === end && heat3dScene.color === heatColor && !animate3d) {
      heat3dScene.palette = palette;
      heat3dScene.shades = null;
      for (const bar of heat3dScene.bars) {
        const rec = heatDayMap.get(bar.date);
        const tx = rec ? rec.tx : 0;
        bar.level = tx > 0 ? Math.min(4, 1 + Math.floor(Math.sqrt(tx / (peak || 1)) * 3)) : 0;
        bar.targetH = tx > 0 ? 8 + Math.pow(tx / (peak || 1), 0.65) * 82 : 1.5;
        bar.curH = bar.targetH;
        bar.lastDrawnH = -1;
        bar.g.setAttribute('aria-label', t('heat.cellAria', { date: bar.date, tx: fmtBytes(tx), cost: fmtCost(tx) }));
      }
      updateHeat3dSelectionStrokes();
      heat3dScene.lastCamKey = '';
      drawHeat3D();
      return;
    }

    const step = 11, halfSize = 4.5, cx = (weeks - 1) * step / 2, cy = 3 * step;
    const NS = 'http://www.w3.org/2000/svg';
    const baseEl = document.createElementNS(NS, 'polygon');
    baseEl.setAttribute('class', 'heat-3d-base');
    const bars = [];
    const light = theme === 'light';
    const selStroke = light ? '#1d4ed8' : '#dbeafe';
    const idleStroke = light ? 'rgba(15,23,42,0.12)' : 'rgba(255,255,255,0.06)';
    for (let index = 0; index < days.length; index++) {
      const dk = days[index];
      if (dk < start || dk > end) continue;
      const rec = heatDayMap.get(dk);
      const tx = rec ? rec.tx : 0;
      const level = tx > 0 ? Math.min(4, 1 + Math.floor(Math.sqrt(tx / (peak || 1)) * 3)) : 0;
      const week = Math.floor(index / 7), day = index % 7;
      const targetH = tx > 0 ? 8 + Math.pow(tx / (peak || 1), 0.65) * 82 : 1.5;
      const curH = animate3d ? 1.5 : targetH;
      const isSel = dk === selectedDay;
      const g = document.createElementNS(NS, 'g');
      g.setAttribute('data-day', dk);
      g.setAttribute('role', 'button');
      g.setAttribute('aria-label', t('heat.cellAria', { date: dk, tx: fmtBytes(tx), cost: fmtCost(tx) }));
      const pX = document.createElementNS(NS, 'path');
      const pY = document.createElementNS(NS, 'path');
      const pTop = document.createElementNS(NS, 'path');
      pTop.setAttribute('stroke', isSel ? selStroke : idleStroke);
      pTop.setAttribute('stroke-width', isSel ? '1.35' : '0.4');
      pTop.setAttribute('stroke-linejoin', 'round');
      g.append(pX, pY, pTop);
      bars.push({
        date: dk, g, pX, pY, pTop,
        wx: week * step - cx, wy: day * step - cy, week, targetH, curH, level, distSq: 0, domIdx: -1,
        hidden: false, dX: '', fX: '', dY: '', fY: '', dTop: '', fTop: '', lastDrawnH: -1,
      });
    }
    svg3d.setAttribute('viewBox', '0 0 680 248');
    svg3d.replaceChildren();
    heat3dScene = {
      start, end, color: heatColor,
      bars, baseEl, palette, rx: cx + halfSize, ry: cy + halfSize, halfSize, weeks,
      basePoints: '', lastCamKey: '', shades: null,
    };
    drawHeat3D();
    if (animate3d) {
      const active = bars.filter((bar) => bar.targetH > 1.5);
      if (active.length) {
        const startTime = performance.now(), duration = 420;
        const tick = (now) => {
          let pending = false;
          for (const bar of active) {
            const elapsed = now - startTime - bar.week * 3.5;
            if (elapsed <= 0) { pending = true; continue; }
            const p = Math.min(1, elapsed / duration);
            if (p < 1) pending = true;
            const eased = 1 - Math.pow(1 - p, 3);
            bar.curH = p >= 1 ? bar.targetH : 1.5 + (bar.targetH - 1.5) * eased;
          }
          drawHeat3D();
          if (pending) heat3dRaf = requestAnimationFrame(tick);
          else heat3dRaf = 0;
        };
        heat3dRaf = requestAnimationFrame(tick);
      }
    }
  }
}

function selectHeatDay(dayStr) {
  if (!state || !dayStr) return;
  const prev = selectedDay;
  selectedDay = dayStr;
  const todayStr = getTodayStr(state);
  svcRange = (dayStr === todayStr) ? 'today' : 'day';

  const heatmapEl = $('heatmap');
  if (prev) {
    const prevEl = heatmapEl.querySelector(`[data-day="${prev}"]`);
    if (prevEl) { prevEl.classList.remove('selected'); prevEl.setAttribute('tabindex', '-1'); prevEl.setAttribute('aria-pressed', 'false'); }
  }
  const nextEl = heatmapEl.querySelector(`[data-day="${dayStr}"]`);
  if (nextEl && !nextEl.disabled) {
    nextEl.classList.add('selected');
    nextEl.setAttribute('tabindex', '0');
    nextEl.setAttribute('aria-pressed', 'true');
  }
  updateHeat3dSelectionStrokes();

  document.querySelectorAll('#svcRangeTabs .seg-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.range === svcRange);
  });
  syncSegmented($('svcRangeTabs'), false);
  lastHeatSignature = '';
  renderSelectedDayBar(state);
  renderServices(state);
}

/* --- Services Breakdown --- */
function renderServices(data) {
  const sl = data.service_ledger || {};
  const meta = sl.meta || [];
  const pillEl = $('svcDayPill');
  const pillTxt = $('svcDayPillText');
  const todayStr = getTodayStr(data);

  if (!sl.ok) {
    pillEl.style.display = 'none';
    $('svcSummary').textContent = t('svc.initializing');
    $('svcShareBar').innerHTML = '';
    lastShareBarKeys = '';
    $('servicesBox').innerHTML = `<div style="color:var(--text-muted)">${escapeHtml(t('svc.noData'))}</div>`;
    return;
  }

  let bucket = {};
  let rangeLabel = '';
  if (svcRange === 'day' && selectedDay && selectedDay !== todayStr) {
    pillEl.style.display = 'inline-flex';
    pillTxt.textContent = selectedDay;
    bucket = (sl.days && sl.days[selectedDay]) || {};
    rangeLabel = selectedDay;
  } else {
    pillEl.style.display = 'none';
    const effRange = svcRange === 'day' ? 'today' : svcRange;
    bucket = sl[effRange] || {};
    rangeLabel = {
      today: t('svc.rangeToday', { date: sl.day_key || '' }),
      month: t('svc.rangeMonth', { month: sl.month_key || '' }),
      total: t('svc.rangeTotal'),
    }[effRange] || '';
  }

  const pubSum = sumPublicBucket(bucket, meta);
  const vpc = bucket['vpc-internal'] || { tx: 0, rx: 0 };

  $('svcSummary').innerHTML = `
    <span>${escapeHtml(t('svc.summaryBillable', { range: rangeLabel }))} <b>↑ ${fmtBytes(pubSum.tx)}</b><span class="cost-hi">${fmtCost(pubSum.tx)}</span></span>
    <span>${escapeHtml(t('svc.summaryVpcExcluded'))} <b>↑ ${fmtBytes(vpc.tx)}</b> / ↓ ${fmtBytes(vpc.rx)}</span>
  `;

  const rows = meta.map((m, idx) => {
    const rec = bucket[m.id] || { tx: 0, rx: 0 };
    return {
      ...m,
      locLabel: getServiceLabel(m),
      locDesc: getServiceDesc(m),
      tx: rec.tx || 0,
      rx: rec.rx || 0,
      idx,
    };
  }).sort((a, b) => (b.tx - a.tx) || (a.idx - b.idx));

  const activeSegs = rows.filter((r) => pubSum.tx > 0 && r.tx > 0);
  const segKey = activeSegs.map((r) => r.id).join(',');
  const shareBarEl = $('svcShareBar');
  if (segKey && segKey === lastShareBarKeys && shareBarEl.children.length === activeSegs.length) {
    activeSegs.forEach((r, i) => {
      const pct = (r.tx / pubSum.tx) * 100;
      const el = shareBarEl.children[i];
      el.style.width = `${Math.max(pct, 1.4).toFixed(1)}%`;
      el.title = `${r.locLabel}: ↑ ${fmtBytes(r.tx)} (${pct.toFixed(1)}%)`;
    });
  } else {
    lastShareBarKeys = segKey;
    shareBarEl.innerHTML = activeSegs.map((r) => {
      const pct = (r.tx / pubSum.tx) * 100;
      return `<div class="share-seg" data-svc="${escapeHtml(r.id)}" style="width:${Math.max(pct, 1.4).toFixed(1)}%;background:${escapeHtml(r.color)}" title="${escapeHtml(r.locLabel)}: ↑ ${fmtBytes(r.tx)} (${pct.toFixed(1)}%)"></div>`;
    }).join('');
  }

  $('servicesBox').innerHTML = rows.map((r) => {
    const pct = pubSum.tx > 0 ? (r.tx / pubSum.tx) * 100 : 0;
    const stCls = r.active === 'active' ? '' : (r.active === 'system' ? 'is-sys' : 'is-down');
    const stTxt = r.active === 'active' ? t('svc.stateActive') : (r.active === 'system' ? t('svc.stateSystem') : r.active);
    return `
      <div class="svc-row">
        <div class="svc-left">
          <div class="svc-name">
            <span class="svc-sw" style="background:${escapeHtml(r.color)}"></span>
            ${escapeHtml(r.locLabel)}
            <span class="svc-state ${stCls}">${escapeHtml(stTxt)}</span>
          </div>
          <div class="svc-desc">${escapeHtml(r.locDesc)}</div>
        </div>
        <div class="svc-nums">
          <div class="svc-tx">
            ↑ ${fmtBytes(r.tx)}
            <span style="color:var(--text-muted);font-weight:400">(${pct.toFixed(1)}%)</span>
            <span class="svc-cost">${fmtCost(r.tx)}</span>
          </div>
          <div class="svc-rx">${escapeHtml(t('svc.inboundFree', { rx: fmtBytes(r.rx) }))}</div>
        </div>
      </div>`;
  }).join('');
}

function formatPeerRoute(cost) {
  const raw = String(cost || '').trim();
  const low = raw.toLowerCase();
  if (low === 'local') return { cls: 'pill-local', label: t('peers.routeLocal') };
  if (low === 'p2p') return { cls: 'pill-p2p', label: t('peers.routeP2p') };
  if (!raw || low === 'relay') return { cls: 'pill-relay', label: t('peers.routeRelay') };
  return { cls: 'pill-relay', label: `${t('peers.routeRelay')} (${raw})` };
}

/* --- Master Render --- */
function renderAll(data, { animateKpis = true } = {}) {
  const vn = data.vnstat || {};
  const sl = data.service_ledger || {};
  const live = data.live || {};
  const sys = data.system || {};
  const iface = data.iface || 'eth0';
  const etIface = data.et_iface || 'easytier0';
  const bindPort = data.bind_port || 1111;
  const titleText = data.title || t('header.defaultTitle');
  const avatarText = data.avatar || 'CM';
  const badgeText = data.badge || t('header.defaultBadge');
  const mbps = data.bandwidth_limit_mbps || 30;
  const nftTable = data.nft_table || 'cloud_traffic_acct';

  $('dashTitle').textContent = titleText;
  $('avatarTile').textContent = avatarText;
  $('dashBadge').textContent = badgeText;
  document.title = t('app.title', { title: titleText });

  const metaParts = [sys.hostname || 'cloud-host'];
  if (data.public_ip) metaParts.push(t('header.metaPublic', { ip: data.public_ip }));
  if (data.intranet_ip) metaParts.push(t('header.metaIntranet', { host: data.intranet_ip, port: bindPort }));
  metaParts.push(t('header.metaIface', { iface, mbps }));
  $('metaSub').textContent = metaParts.join(' · ');

  $('liveKpiTitle').textContent = t('kpi.liveTitle', { iface });
  $('bwCapTag').textContent = t('kpi.liveTag', { mbps });
  $('svcFootNote').innerHTML = t('svc.footnote', {
    table: escapeHtml(nftTable),
    iface: escapeHtml(iface),
    etIface: escapeHtml(etIface),
  });
  $('updateFoot').textContent = t('footer.updatedAt', { time: data.now_str || '--' });

  const vnTodayTx = vn.ok ? (vn.today?.tx || 0) : 0;
  const vnTodayRx = vn.ok ? (vn.today?.rx || 0) : 0;
  const vnMonthTx = vn.ok ? (vn.month?.tx || 0) : 0;
  const vnMonthRx = vn.ok ? (vn.month?.rx || 0) : 0;

  const slToday = sl.ok ? sumPublicBucket(sl.today, sl.meta) : null;
  const slMonth = sl.ok ? sumPublicBucket(sl.month, sl.meta) : null;

  const todayBillTx = slToday ? slToday.tx : vnTodayTx;
  const todayFreeRx = slToday ? slToday.rx : vnTodayRx;
  const monthBillTx = slMonth ? slMonth.tx : vnMonthTx;
  const monthFreeRx = slMonth ? slMonth.rx : vnMonthRx;

  const price = getPrice();
  const budget = getBudget();
  const todayCny = (todayBillTx / GB) * price;
  const monthCny = (monthBillTx / GB) * price;
  const budgetPct = Math.min(100, (monthCny / budget) * 100);
  const kpiDur = animateKpis ? 360 : 0;
  const langKey = getLang();

  animateNumber('todayTx', todayBillTx, (v, tgt) => fmtBytesForTarget(v, tgt), { key: `todayTx:${langKey}`, duration: kpiDur });
  animateNumber('todayCost', todayCny, (v, tgt) => t('kpi.todayCostEst', { cost: fmtCostVal(v, tgt) }), { key: `todayCost:${langKey}`, duration: kpiDur });
  $('todaySub').textContent = t('kpi.todaySub', { rx: fmtBytes(todayFreeRx), iface, rawTx: fmtBytes(vnTodayTx) });

  animateNumber('monthTx', monthBillTx, (v, tgt) => fmtBytesForTarget(v, tgt), { key: `monthTx:${langKey}`, duration: kpiDur });
  animateNumber('monthCost', monthCny, (v, tgt) => t('kpi.monthCostEst', { cost: fmtCostVal(v, tgt), budget: budget.toFixed(0) }), { key: `monthCost:${budget.toFixed(0)}:${langKey}`, duration: kpiDur });
  const bBar = $('budgetBar');
  bBar.style.width = Math.max(budgetPct, monthBillTx > 0 ? 1.2 : 0).toFixed(1) + '%';
  bBar.style.background = budgetPct >= 85 ? 'var(--danger)' : budgetPct >= 50 ? 'var(--warning)' : 'var(--success)';
  $('budgetSub').textContent = t('kpi.budgetSub', { pct: budgetPct.toFixed(2), rx: fmtBytes(monthFreeRx) });

  const txBps = live.tx_bps || 0;
  const rxBps = live.rx_bps || 0;
  const limitBps = mbps * 1e6;
  const bwPct = Math.min(100, (txBps / limitBps) * 100);
  animateNumber('liveTxRate', txBps, (v) => '↑ ' + fmtBps(v), { key: `liveTxRate:${langKey}`, duration: animateKpis ? 340 : 0 });
  $('bwBar').style.width = Math.max(bwPct, txBps > 0 ? 1.5 : 0).toFixed(1) + '%';
  $('liveRxRate').textContent = t('kpi.liveSub', { rx: fmtBps(rxBps), pct: bwPct.toFixed(1) });

  $('uptimeTag').textContent = t('kpi.uptimeTag', { uptime: fmtUptime(sys.uptime_sec) });
  animateNumber('bootTx', live.boot_tx_bytes || 0, (v, tgt) => '↑ ' + fmtBytesForTarget(v, tgt), { key: `bootTx:${langKey}`, duration: kpiDur });
  $('bootSub').textContent = t('kpi.bootSub', { iface, rx: fmtBytes(live.boot_rx_bytes || 0) });
  const loadStr = (sys.load || [0, 0, 0]).map((x) => Number(x).toFixed(2)).join('/');
  const memShort = `${(Number(sys.mem_used || 0) / (1024 ** 2)).toFixed(0)}M/${(Number(sys.mem_total || 0) / GB).toFixed(1)}G (${sys.mem_pct ?? 0}%)`;
  $('sysSub').textContent = t('kpi.sysSub', { mem: memShort, load: loadStr });
  $('sysSub').title = t('kpi.sysSub', { mem: `${fmtBytes(sys.mem_used)} / ${fmtBytes(sys.mem_total)} (${sys.mem_pct ?? 0}%)`, load: loadStr });

  renderHeat(data);
  renderServices(data);

  $('etTotalSub').textContent = `${etIface} · ↑ ${fmtBytes(live.et_tx_bytes || 0)} / ↓ ${fmtBytes(live.et_rx_bytes || 0)}`;
  const peers = data.peers || [];
  if (!peers.length) {
    $('peersBody').innerHTML = `<tr><td colspan="5" style="color:var(--text-muted)">${escapeHtml(t('peers.empty'))}</td></tr>`;
  } else {
    $('peersBody').innerHTML = peers.map((p) => {
      const route = formatPeerRoute(p.cost);
      const lat = p.lat_ms === '-' ? '-' : `${p.lat_ms} ms`;
      const traffic = String(p.cost || '').toLowerCase() === 'local' ? '-' : `${p.rx_bytes} / ${p.tx_bytes}`;
      return `<tr>
        <td><div class="peer-host" title="${escapeHtml(p.hostname)}">${escapeHtml(p.hostname)}</div></td>
        <td class="mono">${escapeHtml(p.ipv4)}</td>
        <td><span class="${route.cls}">${escapeHtml(route.label)}</span></td>
        <td class="mono">${escapeHtml(lat)}</td>
        <td class="mono" style="color:var(--text-muted)">${escapeHtml(traffic)}</td>
      </tr>`;
    }).join('');
  }

  drawChart(data, { animate: animateKpis });
  triggerInitialEntrance();
}

/* --- Canvas Chart Rendering --- */
function drawRoundedTopRect(ctx, x, y, w, h, r) {
  if (h <= 0) return;
  const rad = Math.min(r, w / 2, h);
  ctx.beginPath();
  ctx.moveTo(x, y + h);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h);
  ctx.closePath();
  ctx.fill();
}

function updateChartLegend(data, isRate, isSvcView, hasUnsplit) {
  const viewTabs = $('chartViewTabs');
  const wasHidden = viewTabs.style.display === 'none';
  viewTabs.style.display = isRate ? 'none' : 'inline-flex';
  viewTabs.querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.view === chartView));
  if (!isRate) syncSegmented(viewTabs, wasHidden);

  const iface = data.iface || 'eth0';
  const legendEl = $('chartLegend');
  if (isRate || !isSvcView) {
    legendEl.innerHTML = `
      <span><i class="sw" style="background:var(--series-tx)"></i>${escapeHtml(t('chart.legendTx', { iface }))}</span>
      <span><i class="sw" style="background:var(--series-rx)"></i>${escapeHtml(t('chart.legendRx', { iface }))}</span>
    `;
    return;
  }
  const meta = (data.service_ledger && data.service_ledger.meta) || [];
  let html = meta.map((m) =>
    `<span><i class="sw" style="background:${escapeHtml(m.color)}"></i>${escapeHtml(getServiceShortName(m))}</span>`
  ).join('');
  if (hasUnsplit) {
    html += `<span><i class="sw" style="background:rgba(96,146,224,0.62)"></i>${escapeHtml(t('chart.legendPreLedger'))}</span>`;
  }
  legendEl.innerHTML = html;
}

function drawChartFrame(data, progress = 1) {
  const canvas = $('mainChart');
  const wrap = $('chartWrap');
  const dpr = window.devicePixelRatio || 1;
  const W = wrap.clientWidth;
  const H = wrap.clientHeight;
  if (!W || !H) return;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, W, H);

  const txColor = cssVar('--series-tx') || '#3694ff';
  const txFill = cssVar('--series-tx-fill') || 'rgba(54,148,255,0.16)';
  const rxColor = cssVar('--series-rx') || '#38b7bb';
  const rxFill = cssVar('--series-rx-fill') || 'rgba(56,183,187,0.14)';
  const gridColor = cssVar('--chart-grid') || 'rgba(255,255,255,0.06)';
  const cursorColor = cssVar('--chart-cursor') || 'rgba(237,240,244,0.48)';
  const mutedColor = cssVar('--text-muted') || '#828c9e';
  const hoverBg = cssVar('--bg-hover') || 'rgba(255,255,255,0.04)';
  const isLight = htmlEl.getAttribute('data-theme') === 'light';
  const unsplitColor = isLight ? 'rgba(59,130,246,0.42)' : 'rgba(96,146,224,0.58)';

  const iface = data.iface || 'eth0';
  const isRate = chartMode === 'live';
  const isSvcView = !isRate && chartView === 'service';
  const sl = data.service_ledger || {};
  const meta = sl.meta || [];
  const hourActivity = sl.hour_activity || {};

  const titles = {
    live: t('chart.titleLive', { iface }),
    fiveminute: isSvcView ? t('chart.title5mSvc') : t('chart.title5mTxRx', { iface }),
    hour: isSvcView ? t('chart.titleHourSvc') : t('chart.titleHourTxRx', { iface }),
    day: isSvcView ? t('chart.titleDaySvc') : t('chart.titleDayTxRx', { iface }),
    month_list: isSvcView ? t('chart.titleMonthSvc') : t('chart.titleMonthTxRx', { iface }),
  };
  $('chartTitle').textContent = titles[chartMode] || '';

  let pts = [];
  let hasUnsplit = false;
  if (isRate) {
    pts = (data.live?.series || []).map((p) => ({
      key: '',
      label: fmtTime(p.t),
      axisLabel: fmtTime(p.t),
      tx: p.tx_bps || 0,
      rx: p.rx_bps || 0,
      bucket: null,
      activity: null,
    }));
  } else {
    const arr = (data.vnstat?.ok && data.vnstat[chartMode]) ? data.vnstat[chartMode] : [];
    const ledgerMap = {
      fiveminute: sl.fiveminutes || {},
      hour: sl.hours || {},
      day: sl.days || {},
      month_list: sl.months || {},
    }[chartMode] || {};

    pts = arr.map((p, idx) => {
      const key = p.key || '';
      const bucket = (sl.ok && key && ledgerMap[key]) ? ledgerMap[key] : null;
      let tx = p.tx || 0;
      let rx = p.rx || 0;
      let segs = null;
      if (isSvcView && bucket) {
        const pub = sumPublicBucket(bucket, meta);
        tx = pub.tx;
        rx = pub.rx;
        segs = meta.map((m) => ({
          id: m.id,
          label: getServiceShortName(m),
          color: m.color,
          tx: Number(bucket[m.id]?.tx) || 0,
        })).filter((s) => s.tx > 0);
      } else if (isSvcView && tx > 0) {
        hasUnsplit = true;
      }

      let axisLabel = p.label;
      if (chartMode === 'hour' && p.label && p.label.length >= 11) {
        const hhmm = p.label.slice(6);
        axisLabel = (idx === 0 || hhmm === '00:00') ? p.label : hhmm;
      }
      const actKey = chartMode === 'hour' ? key : (chartMode === 'fiveminute' ? key.slice(0, 13) : '');
      return {
        key,
        label: p.label,
        axisLabel,
        tx,
        rx,
        bucket,
        segs,
        activity: actKey ? (hourActivity[actKey] || null) : null,
      };
    });
  }
  updateChartLegend(data, isRate, isSvcView, hasUnsplit);
  lastRenderedPoints = pts;

  if (!pts.length) {
    ctx.fillStyle = mutedColor;
    ctx.font = '12.5px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(t('chart.empty'), W / 2, H / 2);
    return;
  }

  const maxVal = Math.max(
    isRate ? 10000 : 10240,
    ...pts.map((p) => (isSvcView ? p.tx : Math.max(p.tx, p.rx)))
  ) * 1.15;

  ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
  const ySteps = 4;
  let maxYLabelW = 0;
  for (let i = 0; i <= ySteps; i++) {
    const v = maxVal * (i / ySteps);
    const lbl = isRate ? fmtBps(v) : fmtBytes(v);
    maxYLabelW = Math.max(maxYLabelW, ctx.measureText(lbl).width);
  }
  const pad = { l: Math.max(72, Math.ceil(maxYLabelW) + 14), r: 22, t: 16, b: 32 };
  lastPadL = pad.l;
  lastPadR = pad.r;
  const cw = Math.max(10, W - pad.l - pad.r);
  const ch = Math.max(10, H - pad.t - pad.b);

  ctx.strokeStyle = gridColor;
  ctx.lineWidth = 1;
  ctx.fillStyle = mutedColor;
  ctx.textAlign = 'right';
  for (let i = 0; i <= ySteps; i++) {
    const v = maxVal * (i / ySteps);
    const y = Math.round(pad.t + ch - (i / ySteps) * ch) + 0.5;
    ctx.beginPath();
    ctx.moveTo(pad.l, y);
    ctx.lineTo(pad.l + cw, y);
    ctx.stroke();
    ctx.fillText(isRate ? fmtBps(v) : fmtBytes(v), pad.l - 8, y + 3.5);
  }

  if (isRate) {
    const stepX = pts.length > 1 ? cw / (pts.length - 1) : cw;
    ctx.save();
    if (progress < 1) {
      ctx.beginPath();
      ctx.rect(pad.l, pad.t - 4, cw * progress + 2, ch + 8);
      ctx.clip();
    }
    const drawLine = (key, color, fill) => {
      ctx.beginPath();
      pts.forEach((p, idx) => {
        const x = pad.l + idx * stepX;
        const y = pad.t + ch - (p[key] / maxVal) * ch;
        if (idx === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.lineJoin = 'round';
      ctx.stroke();

      ctx.lineTo(pad.l + (pts.length - 1) * stepX, pad.t + ch);
      ctx.lineTo(pad.l, pad.t + ch);
      ctx.closePath();
      const grad = ctx.createLinearGradient(0, pad.t, 0, pad.t + ch);
      grad.addColorStop(0, fill);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fill();
    };
    drawLine('rx', rxColor, rxFill);
    drawLine('tx', txColor, txFill);
    ctx.restore();

    ctx.fillStyle = mutedColor;
    const labelCount = Math.min(Math.max(2, Math.floor(cw / 108)), pts.length);
    const chosenIdx = [];
    for (let i = 0; i < labelCount; i++) {
      const idx = Math.round(i * (pts.length - 1) / Math.max(1, labelCount - 1));
      if (!chosenIdx.length || chosenIdx[chosenIdx.length - 1] !== idx) chosenIdx.push(idx);
    }
    let lastRightEdge = -1e9;
    const lastIdx = chosenIdx[chosenIdx.length - 1];
    const lastW = ctx.measureText(pts[lastIdx].label).width;
    const lastLeftEdge = pad.l + lastIdx * stepX - lastW - 8;
    chosenIdx.forEach((idx, pos) => {
      const lbl = pts[idx].label;
      const w = ctx.measureText(lbl).width;
      const x = pad.l + idx * stepX;
      if (pos === 0) {
        ctx.textAlign = 'left';
        ctx.fillText(lbl, x, H - 10);
        lastRightEdge = x + w + 8;
      } else if (pos === chosenIdx.length - 1) {
        if (x - w >= lastRightEdge) {
          ctx.textAlign = 'right';
          ctx.fillText(lbl, x, H - 10);
        }
      } else {
        const leftEdge = x - w / 2;
        const rightEdge = x + w / 2;
        if (leftEdge >= lastRightEdge && rightEdge <= lastLeftEdge) {
          ctx.textAlign = 'center';
          ctx.fillText(lbl, x, H - 10);
          lastRightEdge = rightEdge + 8;
        }
      }
    });

    if (hoverIndex >= 0 && hoverIndex < pts.length) {
      const x = pad.l + hoverIndex * stepX;
      ctx.strokeStyle = cursorColor;
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(x, pad.t);
      ctx.lineTo(x, pad.t + ch);
      ctx.stroke();
      ctx.setLineDash([]);

      [['rx', rxColor], ['tx', txColor]].forEach(([k, col]) => {
        const y = pad.t + ch - (pts[hoverIndex][k] / maxVal) * ch;
        ctx.beginPath();
        ctx.arc(x, y, 3.5, 0, Math.PI * 2);
        ctx.fillStyle = col;
        ctx.fill();
      });
    }
  } else {
    const slotW = cw / pts.length;
    const scaleY = progress;
    if (isSvcView) {
      const barW = Math.max(5, Math.min(26, slotW * 0.62));
      pts.forEach((p, idx) => {
        const cx = pad.l + slotW * (idx + 0.5);
        if (idx === hoverIndex) {
          ctx.fillStyle = hoverBg;
          ctx.fillRect(pad.l + slotW * idx, pad.t, slotW, ch);
        }
        if (p.segs && p.segs.length) {
          const totalH = Math.max(p.tx > 0 ? 2 : 0, (p.tx / maxVal) * ch) * scaleY;
          let curBottom = pad.t + ch;
          p.segs.forEach((seg, sIdx) => {
            const isTop = sIdx === p.segs.length - 1;
            const segH = Math.max(scaleY > 0.05 ? 1 : 0, (seg.tx / (p.tx || 1)) * totalH);
            const y = curBottom - segH;
            ctx.fillStyle = seg.color;
            if (isTop) drawRoundedTopRect(ctx, cx - barW / 2, y, barW, segH, 3);
            else ctx.fillRect(cx - barW / 2, y, barW, segH);
            curBottom = y;
          });
        } else if (p.tx > 0) {
          const hTx = Math.max(2, (p.tx / maxVal) * ch) * scaleY;
          ctx.fillStyle = unsplitColor;
          drawRoundedTopRect(ctx, cx - barW / 2, pad.t + ch - hTx, barW, hTx, 3);
          if (p.activity && (Object.keys(p.activity.xray_ports || {}).length || p.activity.hbbr_sessions > 0)) {
            ctx.fillStyle = Object.keys(p.activity.xray_ports || {}).length ? '#ebaa64' : '#3694ff';
            ctx.fillRect(cx - barW / 2, pad.t + ch - hTx, barW, Math.min(3, hTx));
          }
        }
      });
    } else {
      const groupW = Math.min(34, slotW * 0.68);
      const barW = Math.max(3, groupW / 2 - 1.5);
      pts.forEach((p, idx) => {
        const cx = pad.l + slotW * (idx + 0.5);
        if (idx === hoverIndex) {
          ctx.fillStyle = hoverBg;
          ctx.fillRect(pad.l + slotW * idx, pad.t, slotW, ch);
        }
        const hTx = Math.max(p.tx > 0 ? 2 : 0, (p.tx / maxVal) * ch) * scaleY;
        const hRx = Math.max(p.rx > 0 ? 2 : 0, (p.rx / maxVal) * ch) * scaleY;
        ctx.fillStyle = txColor;
        drawRoundedTopRect(ctx, cx - barW - 1, pad.t + ch - hTx, barW, hTx, 3);
        ctx.fillStyle = rxColor;
        drawRoundedTopRect(ctx, cx + 1, pad.t + ch - hRx, barW, hRx, 3);
      });
    }

    ctx.fillStyle = mutedColor;
    const minPxGap = 12;
    const maxLabels = Math.max(2, Math.floor(cw / 78));
    const step = Math.max(1, Math.ceil(pts.length / maxLabels));
    const candidates = [];
    for (let idx = 0; idx < pts.length; idx++) {
      if (idx === 0 || idx % step === 0 || idx === pts.length - 1) candidates.push(idx);
    }
    const lastIdx = candidates[candidates.length - 1];
    const lastLbl = pts[lastIdx].axisLabel || pts[lastIdx].label;
    const lastW = ctx.measureText(lastLbl).width;
    const lastX = Math.min(W - 6 - lastW / 2, pad.l + slotW * (lastIdx + 0.5));
    const lastLeftEdge = lastX - lastW / 2 - minPxGap;
    let prevRightEdge = -1e9;

    candidates.forEach((idx, pos) => {
      const lbl = pts[idx].axisLabel || pts[idx].label;
      const w = ctx.measureText(lbl).width;
      const rawCx = pad.l + slotW * (idx + 0.5);
      if (pos === 0) {
        const x = Math.max(pad.l, rawCx - w / 2);
        ctx.textAlign = 'left';
        ctx.fillText(lbl, x, H - 10);
        prevRightEdge = x + w + minPxGap;
      } else if (pos === candidates.length - 1) {
        const x = Math.min(W - 6, rawCx + w / 2);
        if (x - w >= prevRightEdge) {
          ctx.textAlign = 'right';
          ctx.fillText(lbl, x, H - 10);
        }
      } else {
        const leftEdge = rawCx - w / 2;
        const rightEdge = rawCx + w / 2;
        if (leftEdge >= prevRightEdge && rightEdge <= lastLeftEdge) {
          ctx.textAlign = 'center';
          ctx.fillText(lbl, rawCx, H - 10);
          prevRightEdge = rightEdge + minPxGap;
        }
      }
    });
  }
}

function drawChart(data, { animate = true } = {}) {
  const animKey = `${chartMode}|${chartMode === 'live' ? 'rate' : chartView}`;
  const shouldAnimate = animate && !reducedMotion() && animKey !== lastChartAnimKey;
  lastChartAnimKey = animKey;
  if (chartAnimRaf) { cancelAnimationFrame(chartAnimRaf); chartAnimRaf = 0; }
  if (!shouldAnimate) {
    chartAnimProgress = 1;
    drawChartFrame(data, 1);
    return;
  }
  const start = performance.now();
  const duration = 340;
  const tick = (now) => {
    const p = Math.min(1, (now - start) / duration);
    chartAnimProgress = 1 - Math.pow(1 - p, 3);
    drawChartFrame(data, chartAnimProgress);
    if (p < 1) chartAnimRaf = requestAnimationFrame(tick);
    else { chartAnimRaf = 0; chartAnimProgress = 1; }
  };
  chartAnimRaf = requestAnimationFrame(tick);
}

/* --- Chart Hover & Tooltips --- */
const chartWrap = $('chartWrap');
const chartTip = $('chartTip');

function handlePointer(clientX) {
  if (!state || !lastRenderedPoints.length) return;
  const rect = chartWrap.getBoundingClientRect();
  const x = clientX - rect.left;
  const padL = lastPadL, padR = lastPadR;
  const cw = Math.max(10, rect.width - padL - padR);
  if (x < padL || x > padL + cw) {
    hoverIndex = -1;
    hideTooltip(chartTip, 'chart');
    drawChartFrame(state, chartAnimProgress);
    return;
  }
  const frac = (x - padL) / cw;
  const idx = chartMode === 'live'
    ? Math.round(frac * (lastRenderedPoints.length - 1))
    : Math.min(lastRenderedPoints.length - 1, Math.floor(frac * lastRenderedPoints.length));
  hoverIndex = Math.max(0, Math.min(lastRenderedPoints.length - 1, idx));
  const pt = lastRenderedPoints[hoverIndex];
  const isRate = chartMode === 'live';
  const iface = state.iface || 'eth0';

  let tipHtml = `<div class="tt-title">${escapeHtml(pt.label)}</div>`;
  if (isRate) {
    tipHtml += `
      <div class="tt-row"><span style="color:var(--series-tx)">${escapeHtml(t('chart.tipTx'))}</span><b>${fmtBps(pt.tx)}</b></div>
      <div class="tt-row"><span style="color:var(--series-rx)">${escapeHtml(t('chart.tipRx'))}</span><b>${fmtBps(pt.rx)}</b></div>
    `;
  } else if (pt.bucket && state.service_ledger?.meta) {
    const meta = state.service_ledger.meta;
    const pub = sumPublicBucket(pt.bucket, meta);
    const rows = meta
      .map((m) => ({ label: getServiceShortName(m), color: m.color, tx: Number(pt.bucket[m.id]?.tx) || 0 }))
      .filter((r) => r.tx > 0)
      .sort((a, b) => b.tx - a.tx);
    tipHtml += `
      <div class="tt-row"><span style="color:var(--series-tx)">${escapeHtml(t('heat.tipBillableTx'))}</span><b>${fmtBytes(pub.tx)} <span style="color:var(--accent-text)">${fmtCost(pub.tx)}</span></b></div>
      <div class="tt-row"><span style="color:var(--series-rx)">${escapeHtml(t('heat.tipPublicRx'))}</span><b>${fmtBytes(pub.rx)}</b></div>
    `;
    if (rows.length) {
      tipHtml += `<div class="tt-sub">` + rows.map((r) => {
        const pct = pub.tx > 0 ? (r.tx / pub.tx) * 100 : 0;
        return `<div class="tt-row"><span class="tt-svc"><i class="sw" style="background:${escapeHtml(r.color)}"></i>${escapeHtml(r.label)}</span><b>${fmtBytes(r.tx)} (${pct.toFixed(0)}%)</b></div>`;
      }).join('') + `</div>`;
    }
  } else {
    tipHtml += `
      <div class="tt-row"><span style="color:var(--series-tx)">${escapeHtml(t('chart.tipIfaceTx', { iface }))}</span><b>${fmtBytes(pt.tx)}</b></div>
      <div class="tt-row"><span style="color:var(--series-rx)">${escapeHtml(t('chart.tipIfaceRx', { iface }))}</span><b>${fmtBytes(pt.rx)}</b></div>
      <div class="tt-row" style="margin-top:4px;border-top:1px solid var(--border-subtle);padding-top:4px;"><span style="color:var(--text-muted)">${escapeHtml(t('chart.tipEstCap'))}</span><b style="color:var(--accent-text)">${fmtCost(pt.tx)}</b></div>
    `;
  }

  if (!isRate && pt.activity) {
    const xPorts = Object.entries(pt.activity.xray_ports || {});
    const hbCnt = Number(pt.activity.hbbr_sessions || 0);
    const hbSec = Number(pt.activity.hbbr_sec || 0);
    const lines = [];
    if (xPorts.length) {
      const topStr = xPorts.slice(0, 5).map(([k, v]) => `${escapeHtml(k)}×${v}`).join(' · ');
      lines.push(`<div><span style="color:#ebaa64">${escapeHtml(t('chart.tipXrayPorts'))}</span><span class="tt-ports">${topStr}</span></div>`);
    }
    if (hbCnt > 0 || hbSec > 0) {
      lines.push(`<div><span style="color:#3694ff">${escapeHtml(t('chart.tipHbbr'))}</span><b>${escapeHtml(t('chart.tipHbbrValue', { count: hbCnt, dur: fmtDurationSec(hbSec) }))}</b></div>`);
    }
    if (lines.length) tipHtml += `<div class="tt-sub">${lines.join('')}</div>`;
  }

  chartTip.innerHTML = tipHtml;
  const tipW = chartTip.offsetWidth || 210;
  const tipH = chartTip.offsetHeight || 110;
  const left = (x + 14 + tipW > rect.width) ? Math.max(6, x - tipW - 14) : x + 14;
  const top = Math.max(6, Math.min(rect.height - tipH - 6, 10));
  showTooltip(chartTip, 'chart', left, top);
  drawChartFrame(state, chartAnimProgress);
}

chartWrap.addEventListener('mousemove', (e) => handlePointer(e.clientX));
chartWrap.addEventListener('touchstart', (e) => {
  if (e.touches[0]) handlePointer(e.touches[0].clientX);
}, { passive: true });
chartWrap.addEventListener('mouseleave', () => {
  hoverIndex = -1;
  hideTooltip(chartTip, 'chart');
  if (state) drawChartFrame(state, chartAnimProgress);
});

/* --- Segmented Control Handlers --- */
$('chartTabs').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-mode]');
  if (!btn || btn.dataset.mode === chartMode) return;
  chartMode = btn.dataset.mode;
  hoverIndex = -1;
  hideTooltip(chartTip, 'chart');
  document.querySelectorAll('#chartTabs .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
  syncSegmented($('chartTabs'), false);
  if (state) drawChart(state, { animate: true });
});

$('chartViewTabs').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-view]');
  if (!btn || btn.dataset.view === chartView) return;
  chartView = btn.dataset.view;
  safeStorageSet('kata_cloud_monitor_chart_view', chartView);
  safeStorageSet('aliyun_dash_chart_view', chartView);
  hoverIndex = -1;
  hideTooltip(chartTip, 'chart');
  document.querySelectorAll('#chartViewTabs .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
  syncSegmented($('chartViewTabs'), false);
  if (state) drawChart(state, { animate: true });
});

$('svcRangeTabs').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-range]');
  if (!btn) return;
  svcRange = btn.dataset.range;
  if (svcRange === 'today' && state) {
    selectedDay = getTodayStr(state);
    lastHeatSignature = '';
    renderHeat(state);
  }
  document.querySelectorAll('#svcRangeTabs .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
  syncSegmented($('svcRangeTabs'), false);
  if (state) renderServices(state);
});

$('heatViewTabs').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-view]');
  if (!btn || btn.dataset.view === heatView) return;
  heatView = btn.dataset.view;
  safeStorageSet('kata_cloud_monitor_heat_view', heatView);
  safeStorageSet('aliyun_dash_heat_view', heatView);
  hideTooltip($('heatTip'), 'heat');
  document.querySelectorAll('#heatViewTabs .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
  syncSegmented($('heatViewTabs'), false);
  lastHeatSignature = '';
  if (state) renderHeat(state);
});

$('svcDayReset').addEventListener('click', () => {
  if (!state) return;
  selectHeatDay(getTodayStr(state));
});

heatYearEl.addEventListener('change', () => {
  heatYear = heatYearEl.value;
  lastHeatSignature = '';
  lastHeat3dKey = '';
  if (state) renderHeat(state);
});

heatColorEl.addEventListener('change', () => {
  heatColor = heatColorEl.value;
  safeStorageSet('kata_cloud_monitor_heat_color', heatColor);
  safeStorageSet('aliyun_dash_heat_color', heatColor);
  lastHeatSignature = '';
  lastHeat3dKey = '';
  if (state) renderHeat(state);
});

/* --- Heatmap 2D & 3D Tooltips & Interactions --- */
const heatmapEl = $('heatmap');
const heatCardBody = $('heatCardBody');
const heatTip = $('heatTip');

function buildHeatTipHtml(dk) {
  const rec = heatDayMap.get(dk);
  const dow = getWeekdayName(new Date(dk + 'T12:00:00Z').getUTCDay());
  const tx = rec ? rec.tx : 0;
  const rx = rec ? rec.rx : 0;
  let topSvcsHtml = '';
  if (rec && rec.bucket && state.service_ledger?.meta) {
    const top = state.service_ledger.meta
      .map((m) => ({ label: getServiceShortName(m), tx: Number(rec.bucket[m.id]?.tx) || 0 }))
      .filter((x) => x.tx > 0)
      .sort((a, b) => b.tx - a.tx)
      .slice(0, 2);
    if (top.length) {
      topSvcsHtml = `<div class="tt-sub">${top.map((x) => `${escapeHtml(x.label)} ${fmtBytes(x.tx)}`).join(' · ')}</div>`;
    }
  }
  return `
    <div class="tt-title">${escapeHtml(dk)} (${escapeHtml(dow)})</div>
    <div class="tt-row"><span style="color:var(--series-tx)">${escapeHtml(t('heat.tipBillableTx'))}</span><b>${fmtBytes(tx)}</b></div>
    <div class="tt-row"><span style="color:var(--text-muted)">${escapeHtml(t('heat.tipEstCost'))}</span><b style="color:var(--accent-text)">${fmtCost(tx)}</b></div>
    <div class="tt-row"><span style="color:var(--series-rx)">${escapeHtml(t('heat.tipPublicRx'))}</span><b>${fmtBytes(rx)}</b></div>
    ${topSvcsHtml}
  `;
}

function showHeatTipAtAnchor(dk, anchorRect) {
  if (!state || !dk || !anchorRect) return;
  heatTip.innerHTML = buildHeatTipHtml(dk);
  const cardRect = heatCardBody.getBoundingClientRect();
  const tipW = heatTip.offsetWidth || 190;
  const tipH = heatTip.offsetHeight || 100;
  let left = (anchorRect.left - cardRect.left) + anchorRect.width / 2 - tipW / 2;
  left = Math.max(8, Math.min(cardRect.width - tipW - 8, left));
  let top = (anchorRect.top - cardRect.top) - tipH - 8;
  if (top < 6) top = (anchorRect.bottom - cardRect.top) + 8;
  showTooltip(heatTip, 'heat', left, top);
}

heatmapEl.addEventListener('mouseover', (e) => {
  const cell = e.target.closest('button.heat-cell');
  if (cell && !cell.disabled) showHeatTipAtAnchor(cell.dataset.day, cell.getBoundingClientRect());
});
heatmapEl.addEventListener('focusin', (e) => {
  const cell = e.target.closest('button.heat-cell');
  if (cell && !cell.disabled) showHeatTipAtAnchor(cell.dataset.day, cell.getBoundingClientRect());
});
heatmapEl.addEventListener('mouseleave', () => hideTooltip(heatTip, 'heat'));
heatmapEl.addEventListener('focusout', (e) => {
  if (!heatmapEl.contains(e.relatedTarget)) hideTooltip(heatTip, 'heat');
});
heatmapEl.addEventListener('click', (e) => {
  const cell = e.target.closest('button.heat-cell');
  if (!cell || cell.disabled) return;
  selectHeatDay(cell.dataset.day);
});
heatmapEl.addEventListener('keydown', (e) => {
  if (!state) return;
  const delta = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 }[e.key];
  if (delta === undefined && e.key !== 'Home' && e.key !== 'End') return;
  e.preventDefault();
  const { start, end } = computeHeatDays(getTodayStr(state));
  let nextDay = e.key === 'Home' ? start : e.key === 'End' ? end : shiftDateStr(selectedDay || end, delta);
  if (nextDay < start) nextDay = start;
  if (nextDay > end) nextDay = end;
  selectHeatDay(nextDay);
  heatmapEl.querySelector(`[data-day="${nextDay}"]`)?.focus();
});

/* 3D SVG pointer orbit / pan / pinch / zoom / hover / click */
const heat3dEl = $('heat3d');
heat3dEl.addEventListener('pointerdown', (event) => {
  if ((event.pointerType === 'mouse' && event.button !== 0 && event.button !== 2) || !heat3dScene || heatView !== '3d') return;
  stopHeat3dMotion();
  hideTooltip(heatTip, 'heat');
  heat3dPointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  try { heat3dEl.setPointerCapture(event.pointerId); } catch {}
  heat3dEl.classList.add('is-dragging');
  if (heat3dPointers.size === 2) {
    const [a, b] = [...heat3dPointers.values()];
    heat3dPinch = { lastDist: Math.hypot(b.x - a.x, b.y - a.y) };
    heat3dDrag = null;
    lastHeat3dTap = null;
    return;
  }
  if (heat3dPointers.size === 1) {
    const isPan = event.shiftKey || (event.pointerType === 'mouse' && event.button === 2);
    heat3dDrag = {
      id: event.pointerId,
      mode: isPan ? 'pan' : 'orbit',
      button: event.button,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
      lastT: performance.now(),
      vx: 0,
      vy: 0,
      moved: false,
      targetDay: isPan ? '' : (event.target.closest('[data-day]')?.dataset.day || ''),
    };
  }
});
heat3dEl.addEventListener('pointermove', (event) => {
  if (heat3dPointers.has(event.pointerId)) {
    heat3dPointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  }
  if (heat3dPointers.size === 2 && heat3dPinch) {
    const [a, b] = [...heat3dPointers.values()];
    const newDist = Math.hypot(b.x - a.x, b.y - a.y);
    if (newDist > 10 && heat3dPinch.lastDist > 10) {
      heat3dCam.dist = Math.max(HEAT3D_MIN_DIST, Math.min(HEAT3D_MAX_DIST, heat3dCam.dist * (heat3dPinch.lastDist / newDist)));
      heat3dPinch.lastDist = newDist;
      requestHeat3dDraw();
    }
    return;
  }
  if (!heat3dDrag) {
    if (event.pointerType !== 'touch' && heatView === '3d') {
      const barG = event.target.closest('g[data-day]');
      if (barG && barG.dataset.day) {
        showHeatTipAtAnchor(barG.dataset.day, { left: event.clientX - 4, top: event.clientY - 4, bottom: event.clientY + 4, width: 8 });
      } else {
        hideTooltip(heatTip, 'heat');
      }
    }
    return;
  }
  if (event.pointerId !== heat3dDrag.id) return;
  const dx = event.clientX - heat3dDrag.lastX;
  const dy = event.clientY - heat3dDrag.lastY;
  const dist = Math.hypot(event.clientX - heat3dDrag.startX, event.clientY - heat3dDrag.startY);
  if (!heat3dDrag.moved && dist >= 5) heat3dDrag.moved = true;
  if (heat3dDrag.moved) {
    const now = performance.now();
    const dt = Math.max(8, now - heat3dDrag.lastT);
    if (heat3dDrag.mode === 'pan') {
      const yawRad = heat3dCam.yaw * Math.PI / 180;
      const cosY = Math.cos(yawRad), sinY = Math.sin(yawRad);
      const panScale = heat3dCam.dist / 700;
      const maxX = heat3dScene ? heat3dScene.rx : 290;
      const maxY = heat3dScene ? heat3dScene.ry + 80 : 120;
      heat3dCam.tx = Math.max(-maxX, Math.min(maxX, heat3dCam.tx - (dx * cosY + dy * sinY) * panScale));
      heat3dCam.ty = Math.max(-maxY, Math.min(maxY, heat3dCam.ty + (dx * sinY - dy * cosY) * panScale));
    } else {
      const dYaw = -dx * 0.42;
      const dPitch = dy * 0.32;
      heat3dCam.yaw = normalizeYaw(heat3dCam.yaw + dYaw);
      heat3dCam.pitch = Math.max(HEAT3D_MIN_PITCH, Math.min(HEAT3D_MAX_PITCH, heat3dCam.pitch + dPitch));
      heat3dDrag.vx = heat3dDrag.vx * 0.5 + (dYaw / dt) * 16 * 0.5;
      heat3dDrag.vy = heat3dDrag.vy * 0.5 + (dPitch / dt) * 16 * 0.5;
    }
    heat3dDrag.lastT = now;
    requestHeat3dDraw();
  }
  heat3dDrag.lastX = event.clientX;
  heat3dDrag.lastY = event.clientY;
});
heat3dEl.addEventListener('pointerleave', () => {
  if (!heat3dDrag) hideTooltip(heatTip, 'heat');
});

function endHeat3dDrag(event, cancelled = false) {
  heat3dPointers.delete(event.pointerId);
  try { if (heat3dEl.hasPointerCapture && heat3dEl.hasPointerCapture(event.pointerId)) heat3dEl.releasePointerCapture(event.pointerId); } catch {}
  if (heat3dPointers.size < 2) heat3dPinch = null;
  if (heat3dPointers.size === 0) heat3dEl.classList.remove('is-dragging');
  if (!heat3dDrag || event.pointerId !== heat3dDrag.id) return;
  const drag = heat3dDrag;
  heat3dDrag = null;
  if (drag.moved) {
    lastHeat3dTap = null;
    suppressHeat3dClick = true;
    setTimeout(() => { suppressHeat3dClick = false; }, 0);
    if (drag.button === 2) {
      suppressHeat3dMenu = true;
      setTimeout(() => { suppressHeat3dMenu = false; }, 50);
    }
    if (!cancelled && drag.mode === 'orbit' && !reducedMotion() && (performance.now() - drag.lastT) < 80 && (Math.abs(drag.vx) > 0.25 || Math.abs(drag.vy) > 0.25)) {
      let vx = Math.max(-8, Math.min(8, drag.vx));
      let vy = Math.max(-5, Math.min(5, drag.vy));
      const glide = () => {
        vx *= 0.90;
        vy *= 0.90;
        if (Math.abs(vx) < 0.08 && Math.abs(vy) < 0.08) { heat3dMotionRaf = 0; return; }
        heat3dCam.yaw = normalizeYaw(heat3dCam.yaw + vx);
        heat3dCam.pitch = Math.max(HEAT3D_MIN_PITCH, Math.min(HEAT3D_MAX_PITCH, heat3dCam.pitch + vy));
        drawHeat3D();
        heat3dMotionRaf = requestAnimationFrame(glide);
      };
      heat3dMotionRaf = requestAnimationFrame(glide);
    }
  } else if (!cancelled && drag.mode === 'orbit') {
    const now = performance.now();
    const isDouble = lastHeat3dTap && (now - lastHeat3dTap.t) < 320 && Math.hypot(event.clientX - lastHeat3dTap.x, event.clientY - lastHeat3dTap.y) < 12;
    if (isDouble) {
      lastHeat3dTap = null;
      suppressHeat3dClick = true;
      suppressHeat3dDblclick = true;
      setTimeout(() => { suppressHeat3dClick = false; suppressHeat3dDblclick = false; }, 50);
      resetHeat3dView();
      return;
    }
    lastHeat3dTap = { t: now, x: event.clientX, y: event.clientY };
    if (drag.targetDay && state) {
      suppressHeat3dClick = true;
      setTimeout(() => { suppressHeat3dClick = false; }, 0);
      selectHeatDay(drag.targetDay);
    }
  }
}
heat3dEl.addEventListener('pointerup', (e) => endHeat3dDrag(e, false));
heat3dEl.addEventListener('pointercancel', (e) => endHeat3dDrag(e, true));
heat3dEl.addEventListener('contextmenu', (e) => { if (suppressHeat3dMenu || heat3dDrag?.button === 2) e.preventDefault(); });
heat3dEl.addEventListener('wheel', (e) => {
  if (!heat3dScene || heatView !== '3d') return;
  e.preventDefault();
  stopHeat3dMotion();
  const delta = e.deltaMode === 1 ? e.deltaY * 24 : e.deltaY;
  heat3dCam.dist = Math.max(HEAT3D_MIN_DIST, Math.min(HEAT3D_MAX_DIST, heat3dCam.dist * Math.exp(delta * 0.0012)));
  requestHeat3dDraw();
}, { passive: false });
heat3dEl.addEventListener('dblclick', (e) => {
  e.preventDefault();
  if (suppressHeat3dDblclick) return;
  resetHeat3dView();
});
$('heat3dZoomIn').addEventListener('click', () => zoomHeat3d(0.8));
$('heat3dZoomOut').addEventListener('click', () => zoomHeat3d(1.25));
$('heat3dReset').addEventListener('click', resetHeat3dView);

/* --- Global Popover & Keyboard Event Delegation --- */
document.addEventListener('click', (event) => {
  const selectOptBtn = event.target.closest('#ui-select-menu .ui-select-option');
  if (selectOptBtn && !selectOptBtn.disabled) {
    commitCustomSelectValue(selectOptBtn.dataset.selectValue);
    return;
  }
  const selectTrigger = event.target.closest('.ui-select-trigger');
  if (selectTrigger && !selectTrigger.disabled) {
    const selectEl = selectTrigger.dataset.selectFor ? $(selectTrigger.dataset.selectFor) : null;
    const entry = selectEl ? customSelectMap.get(selectEl) : null;
    if (entry) {
      if (openPopoverKind === 'select' && activeSelectEntry === entry) closeCustomSelect({ restoreFocus: true });
      else openCustomSelect(entry, 'selected');
    }
    return;
  }
  const colorCtrl = event.target.closest('#heatColorControl');
  if (colorCtrl && !event.target.closest('.ui-select-trigger')) {
    event.preventDefault();
    const entry = customSelectMap.get(heatColorEl);
    if (entry) {
      if (openPopoverKind === 'select' && activeSelectEntry === entry) closeCustomSelect({ restoreFocus: true });
      else openCustomSelect(entry, 'selected');
    }
  }
});

document.addEventListener('pointerdown', (event) => {
  if (openPopoverKind === 'select' && activeSelectEntry) {
    const menuEl = $('ui-select-menu');
    const parentLabel = activeSelectEntry.wrapper.closest('label');
    const isOwnLabel = Boolean(parentLabel && parentLabel.contains(event.target));
    if ((!menuEl || !menuEl.contains(event.target)) && !activeSelectEntry.trigger.contains(event.target) && !isOwnLabel) {
      closeCustomSelect({ restoreFocus: false });
    }
  }
});

$('ui-select-menu').addEventListener('pointerdown', (event) => {
  if (event.target.closest('.ui-select-option')) event.preventDefault();
});
$('ui-select-menu').addEventListener('pointermove', (event) => {
  if (openPopoverKind !== 'select') return;
  const optBtn = event.target.closest('.ui-select-option:not(:disabled)');
  if (!optBtn) return;
  const idx = activeSelectOptionBtns.indexOf(optBtn);
  if (idx >= 0 && idx !== activeSelectHighlightIdx) setSelectHighlight(idx, { scroll: false });
});

document.addEventListener('keydown', (event) => {
  if (openPopoverKind === 'select' && activeSelectEntry) {
    if (event.key === 'Escape') { event.preventDefault(); closeCustomSelect({ restoreFocus: true }); return; }
    if (event.key === 'Tab') { closeCustomSelect({ restoreFocus: false }); return; }
    if (event.key === 'ArrowDown') { event.preventDefault(); setSelectHighlight(activeSelectHighlightIdx + 1); return; }
    if (event.key === 'ArrowUp') { event.preventDefault(); setSelectHighlight(activeSelectHighlightIdx - 1); return; }
    if (event.key === 'Home') { event.preventDefault(); setSelectHighlight(0); return; }
    if (event.key === 'End') { event.preventDefault(); setSelectHighlight(activeSelectOptionBtns.length - 1); return; }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      const btn = activeSelectOptionBtns[activeSelectHighlightIdx];
      if (btn) commitCustomSelectValue(btn.dataset.selectValue);
      return;
    }
    if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      selectTypeaheadBuf += event.key.toLowerCase();
      clearTimeout(selectTypeaheadTimer);
      selectTypeaheadTimer = setTimeout(() => { selectTypeaheadBuf = ''; }, 500);
      const start = Math.max(0, activeSelectHighlightIdx);
      const total = activeSelectOptionBtns.length;
      for (let i = 0; i < total; i++) {
        const idx = (start + i) % total;
        const text = (activeSelectOptionBtns[idx].querySelector('.ui-select-option-label')?.textContent || '').trim().toLowerCase();
        if (text.startsWith(selectTypeaheadBuf)) { setSelectHighlight(idx); break; }
      }
      return;
    }
    return;
  }
  const trigger = event.target && event.target.closest ? event.target.closest('.ui-select-trigger') : null;
  if (trigger && !trigger.disabled) {
    const selectEl = trigger.dataset.selectFor ? $(trigger.dataset.selectFor) : null;
    const entry = selectEl ? customSelectMap.get(selectEl) : null;
    if (!entry) return;
    if (event.key === 'Enter' || event.key === ' ' || event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      openCustomSelect(entry, 'selected');
    } else if (event.key === 'Home') {
      event.preventDefault();
      openCustomSelect(entry, 'first');
    } else if (event.key === 'End') {
      event.preventDefault();
      openCustomSelect(entry, 'last');
    }
  }
});

window.addEventListener('scroll', (event) => {
  if (openPopoverKind !== 'select') return;
  const menuEl = $('ui-select-menu');
  if (menuEl && (event.target === menuEl || menuEl.contains(event.target))) return;
  const isViewportScroll = event.target === document || event.target === document.documentElement || event.target === document.body || event.target === window;
  if (isViewportScroll && Math.abs(window.scrollX - popoverOpenedScrollX) <= 2 && Math.abs(window.scrollY - popoverOpenedScrollY) <= 2) return;
  closeCustomSelect({ restoreFocus: false });
}, { capture: true, passive: true });

/* --- Header Controls & Polling --- */
pauseBtn.addEventListener('click', () => {
  paused = !paused;
  connectionStatus = paused ? 'paused' : 'live';
  renderPauseBtn();
  renderConnectionStatus();
});

let isManualRefreshing = false;
refreshBtn.addEventListener('click', () => {
  if (isManualRefreshing) return;
  loadStats({ manual: true });
});

window.addEventListener('resize', () => {
  closeCustomSelect({ restoreFocus: false });
  syncAllIndicators(true);
  if (state) drawChart(state, { animate: false });
});

async function loadStats({ manual = false } = {}) {
  const startAt = performance.now();
  if (manual) {
    isManualRefreshing = true;
    refreshBtn.classList.add('is-loading');
    refreshBtn.disabled = true;
  }
  try {
    const resp = await fetch('/api/stats', { cache: 'no-store' });
    if (!resp.ok) throw new Error('HTTP ' + resp.status);
    state = await resp.json();
    if (!serverDefaultsApplied) {
      serverDefaultsApplied = true;
      if (!userHasSavedPrice && Number.isFinite(Number(state.default_price_per_gb))) {
        priceInput.value = Number(state.default_price_per_gb).toFixed(2);
      }
      if (!userHasSavedBudget && Number.isFinite(Number(state.default_budget_cny))) {
        budgetInput.value = String(Number(state.default_budget_cny));
      }
    }
    renderAll(state);
    if (!paused) {
      connectionStatus = 'live';
      renderConnectionStatus();
    }
  } catch {
    connectionStatus = 'error';
    renderConnectionStatus();
  } finally {
    if (manual) {
      const wait = Math.max(0, 320 - (performance.now() - startAt));
      setTimeout(() => {
        isManualRefreshing = false;
        refreshBtn.classList.remove('is-loading');
        refreshBtn.disabled = false;
      }, wait);
    }
  }
}

/* Initialize custom selects, saved segmented states & sliding pills */
enhanceSelect(heatYearEl);
enhanceSelect(heatColorEl);
document.querySelectorAll('#heatViewTabs .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.view === heatView));
document.querySelectorAll('#chartViewTabs .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.view === chartView));
syncAllIndicators(true);

loadStats();
setInterval(() => { if (!paused) loadStats(); }, 3000);
