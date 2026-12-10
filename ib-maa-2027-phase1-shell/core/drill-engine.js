/**
 * core/drill-engine.js
 * Loads module drills.json, filters by SL/HL, renders KaTeX + IB command-term tooltips,
 * and manages progressive M1/A1/R1/AG markscheme reveals + May 2025 Examiner Trap alerts.
 */

import { getLevel, markDrillComplete, isDrillComplete } from './state.js';

const COMMAND_TERMS = {
  'Write down': 'Obtain the answer(s) by extracting information. Little or no calculation required.',
  'State': 'Give a specific name, value, or brief answer without explanation or calculation.',
  'Find': 'Obtain an answer showing relevant stages in the working.',
  'Determine': 'Obtain the only possible answer.',
  'Show that': 'Obtain the required result without working backwards from the given answer (AG).',
  'Hence': 'Must use the preceding work to obtain the required result; alternative methods get no credit.',
  'Hence or otherwise': 'Preceding work is suggested, but other valid methods also receive credit.',
  'Sketch': 'Represent by a labelled graph showing general shape, asymptotes, and key features.',
  'Justify': 'Give valid mathematical reasons or evidence to support an answer or conclusion.',
  'Deduce': 'Reach a conclusion logically from the information given.',
  'Prove': 'Use a formal sequence of logical steps to obtain the required result.'
};

function annotateCommandTerms(text) {
  let output = text;
  Object.entries(COMMAND_TERMS).forEach(([term, def]) => {
    const regex = new RegExp(`\\b(${term})\\b`, 'g');
    output = output.replace(
      regex,
      `<span class="command-term" title="${def}">$1</span>`
    );
  });
  return output;
}

function getTagClass(tag) {
  if (tag.includes('AG')) return 'AG';
  if (tag.includes('R')) return 'R';
  if (tag.includes('M')) return 'M';
  return 'A';
}

export class DrillEngine {
  constructor(containerEl, jsonPath) {
    this.container = containerEl;
    this.jsonPath = jsonPath;
    this.allDrills = [];
    this.filteredDrills = [];
    this.currentIndex = 0;
    this.revealedSteps = 0;

    window.addEventListener('ib-state-change', () => {
      this._filterByLevel();
      this.render();
    });
  }

  async init() {
    try {
      const res = await fetch(this.jsonPath);
      if (!res.ok) throw new Error(`HTTP ${res.status} loading ${this.jsonPath}`);
      const data = await res.json();
      this.allDrills = data.drills || [];
      this._filterByLevel();
      this.render();
    } catch (err) {
      this.container.innerHTML = `
        <div class="trap-alert">
          <strong>Failed to load drills:</strong> ${err.message}.<br>
          If previewing locally on Windows, open via VS Code Live Server (not <code>file://</code>).
        </div>`;
    }
  }

  _filterByLevel() {
    const level = getLevel();
    this.filteredDrills = this.allDrills.filter((d) =>
      level === 'HL' ? true : d.level === 'SL'
    );
    if (this.currentIndex >= this.filteredDrills.length) {
      this.currentIndex = 0;
    }
    this.revealedSteps = 0;
  }

  _renderMath() {
    if (typeof window.renderMathInElement === 'function') {
      window.renderMathInElement(this.container, {
        delimiters: [
          { left: '$$', right: '$$', display: true },
          { left: '$', right: '$', display: false }
        ],
        throwOnError: false
      });
    }
  }

  render() {
    if (!this.filteredDrills.length) {
      this.container.innerHTML = '<p style="color:var(--text-muted)">No drills available for this level yet.</p>';
      return;
    }

    const drill = this.filteredDrills[this.currentIndex];
    const done = isDrillComplete(drill.id);

    const stepsHtml = drill.markscheme.map((step, idx) => `
      <div class="ms-step ${idx < this.revealedSteps ? '' : 'hidden'}">
        <div>${step.work}</div>
        <span class="ms-tag ${getTagClass(step.mark)}">${step.mark}</span>
      </div>
    `).join('');

    const trapHtml = (drill.examinerTrap && this.revealedSteps >= drill.markscheme.length)
      ? `<div class="trap-alert"><strong>Examiner Trap (May 2025):</strong> ${drill.examinerTrap}</div>`
      : '';

    this.container.innerHTML = `
      <div class="drill-header">
        <div>
          <span class="paper-badge">${drill.paper}</span>
          <span class="syllabus-tag ${drill.level === 'HL' ? 'hl-only' : ''}">${drill.syllabusRef}</span>
        </div>
        <span style="font-size:0.82rem; color:var(--text-muted); font-weight:600;">
          Question ${this.currentIndex + 1} / ${this.filteredDrills.length} &middot; [${drill.marks} marks]
        </span>
      </div>

      <div class="drill-prompt">${annotateCommandTerms(drill.prompt)}</div>

      <div class="btn-row">
        <button class="btn btn-primary" id="btn-reveal-next" ${this.revealedSteps >= drill.markscheme.length ? 'disabled' : ''}>
          Reveal Next Step (${this.revealedSteps}/${drill.markscheme.length})
        </button>
        <button class="btn" id="btn-reveal-all">Show Full Markscheme</button>
        <button class="btn" id="btn-toggle-done">${done ? '✓ Mastered' : 'Mark Mastered'}</button>
      </div>

      <div class="markscheme-steps">${stepsHtml}</div>
      ${trapHtml}

      <div class="btn-row" style="justify-content:space-between; margin-top:1.1rem; padding-top:0.8rem; border-top:1px solid var(--border);">
        <button class="btn" id="btn-prev" ${this.currentIndex === 0 ? 'disabled' : ''}>&larr; Previous</button>
        <button class="btn" id="btn-next" ${this.currentIndex === this.filteredDrills.length - 1 ? 'disabled' : ''}>Next &rarr;</button>
      </div>
    `;

    this.container.querySelector('#btn-reveal-next')?.addEventListener('click', () => {
      if (this.revealedSteps < drill.markscheme.length) {
        this.revealedSteps++;
        this.render();
      }
    });

    this.container.querySelector('#btn-reveal-all')?.addEventListener('click', () => {
      this.revealedSteps = drill.markscheme.length;
      this.render();
    });

    this.container.querySelector('#btn-toggle-done')?.addEventListener('click', () => {
      markDrillComplete(drill.id, !done);
    });

    this.container.querySelector('#btn-prev')?.addEventListener('click', () => {
      if (this.currentIndex > 0) {
        this.currentIndex--;
        this.revealedSteps = 0;
        this.render();
      }
    });

    this.container.querySelector('#btn-next')?.addEventListener('click', () => {
      if (this.currentIndex < this.filteredDrills.length - 1) {
        this.currentIndex++;
        this.revealedSteps = 0;
        this.render();
      }
    });

    this._renderMath();
  }
}
