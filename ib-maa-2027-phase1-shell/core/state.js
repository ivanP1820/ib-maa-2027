/**
 * core/state.js
 * Global state manager for SL/HL level toggle and localStorage mastery tracking.
 * Zero external dependencies. Works across index.html and all module pages.
 */

const STORAGE_KEY = 'ib_maa_2027_state_v1';

const DEFAULT_STATE = {
  level: 'SL',            // 'SL' | 'HL'
  completedDrills: {},    // { "m1-q1": true, ... }
  syllabusChecked: {}     // { "SL 2.8": true, ... }
};

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_STATE };
    const parsed = JSON.parse(raw);
    return {
      level: parsed.level === 'HL' ? 'HL' : 'SL',
      completedDrills: parsed.completedDrills || {},
      syllabusChecked: parsed.syllabusChecked || {}
    };
  } catch (err) {
    console.warn('[state.js] Failed to read localStorage, using defaults.', err);
    return { ...DEFAULT_STATE };
  }
}

let state = loadState();

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.warn('[state.js] Failed to persist state.', err);
  }
}

function applyLevelToDOM() {
  document.body.setAttribute('data-level', state.level);
  document.querySelectorAll('[data-set-level]').forEach((btn) => {
    const isTarget = btn.getAttribute('data-set-level') === state.level;
    btn.classList.toggle('active', isTarget);
    btn.setAttribute('aria-pressed', String(isTarget));
  });
}

export function getLevel() {
  return state.level;
}

export function setLevel(newLevel) {
  const normalized = newLevel === 'HL' ? 'HL' : 'SL';
  if (state.level === normalized) return;
  state.level = normalized;
  saveState();
  applyLevelToDOM();
  window.dispatchEvent(new CustomEvent('ib-state-change', { detail: { ...state } }));
}

export function markDrillComplete(drillId, isComplete = true) {
  state.completedDrills[drillId] = Boolean(isComplete);
  saveState();
  window.dispatchEvent(new CustomEvent('ib-state-change', { detail: { ...state } }));
}

export function isDrillComplete(drillId) {
  return Boolean(state.completedDrills[drillId]);
}

export function getCompletionCount() {
  return Object.values(state.completedDrills).filter(Boolean).length;
}

export function initGlobalState() {
  applyLevelToDOM();
  document.querySelectorAll('[data-set-level]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setLevel(btn.getAttribute('data-set-level'));
    });
  });
}
