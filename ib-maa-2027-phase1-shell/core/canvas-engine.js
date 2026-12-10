/**
 * core/canvas-engine.js
 * Reusable HiDPI HTML5 Canvas coordinate plane for IB Math AA visualizers (M1–M4).
 * Supports pan/zoom, discontinuity-safe function plotting, asymptotes, points, and shading.
 */

export class MathCanvas {
  constructor(canvasElement, options = {}) {
    this.canvas = canvasElement;
    this.ctx = canvasElement.getContext('2d');

    this.defaultView = {
      xMin: options.xMin ?? -10,
      xMax: options.xMax ?? 10,
      yMin: options.yMin ?? -6,
      yMax: options.yMax ?? 6
    };
    this.view = { ...this.defaultView };
    this.onViewChange = options.onViewChange || null;

    this.isDragging = false;
    this.lastMouse = { x: 0, y: 0 };

    this._bindEvents();
    this.resize();
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    this.width = Math.max(1, rect.width);
    this.height = Math.max(1, rect.height);
    this.canvas.width = Math.round(this.width * dpr);
    this.canvas.height = Math.round(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  resetView() {
    this.view = { ...this.defaultView };
    if (this.onViewChange) this.onViewChange();
  }

  toCanvasX(x) {
    return ((x - this.view.xMin) / (this.view.xMax - this.view.xMin)) * this.width;
  }

  toCanvasY(y) {
    return this.height - ((y - this.view.yMin) / (this.view.yMax - this.view.yMin)) * this.height;
  }

  toMathX(px) {
    return this.view.xMin + (px / this.width) * (this.view.xMax - this.view.xMin);
  }

  toMathY(py) {
    return this.view.yMin + ((this.height - py) / this.height) * (this.view.yMax - this.view.yMin);
  }

  clear() {
    this.ctx.fillStyle = '#ffffff';
    this.ctx.fillRect(0, 0, this.width, this.height);
  }

  _niceStep(range) {
    const rough = range / 10;
    const pow10 = Math.pow(10, Math.floor(Math.log10(rough)));
    const frac = rough / pow10;
    if (frac <= 1.5) return 1 * pow10;
    if (frac <= 3.5) return 2 * pow10;
    if (frac <= 7.5) return 5 * pow10;
    return 10 * pow10;
  }

  drawGrid() {
    const ctx = this.ctx;
    const stepX = this._niceStep(this.view.xMax - this.view.xMin);
    const stepY = this._niceStep(this.view.yMax - this.view.yMin);

    ctx.save();
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;

    const startX = Math.ceil(this.view.xMin / stepX) * stepX;
    for (let x = startX; x <= this.view.xMax; x += stepX) {
      const px = this.toCanvasX(x);
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px, this.height);
      ctx.stroke();
    }

    const startY = Math.ceil(this.view.yMin / stepY) * stepY;
    for (let y = startY; y <= this.view.yMax; y += stepY) {
      const py = this.toCanvasY(y);
      ctx.beginPath();
      ctx.moveTo(0, py);
      ctx.lineTo(this.width, py);
      ctx.stroke();
    }

    // Axes
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.5;
    const axisX = this.toCanvasX(0);
    const axisY = this.toCanvasY(0);

    if (axisY >= 0 && axisY <= this.height) {
      ctx.beginPath();
      ctx.moveTo(0, axisY);
      ctx.lineTo(this.width, axisY);
      ctx.stroke();
    }
    if (axisX >= 0 && axisX <= this.width) {
      ctx.beginPath();
      ctx.moveTo(axisX, 0);
      ctx.lineTo(axisX, this.height);
      ctx.stroke();
    }

    // Tick labels
    ctx.fillStyle = '#64748b';
    ctx.font = '11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const labelY = Math.min(Math.max(axisY + 14, 14), this.height - 6);
    for (let x = startX; x <= this.view.xMax; x += stepX) {
      if (Math.abs(x) < stepX * 1e-6) continue;
      ctx.fillText(Number(x.toFixed(4)).toString(), this.toCanvasX(x), labelY);
    }

    ctx.textAlign = 'right';
    const labelX = Math.min(Math.max(axisX - 6, 26), this.width - 6);
    for (let y = startY; y <= this.view.yMax; y += stepY) {
      if (Math.abs(y) < stepY * 1e-6) continue;
      ctx.fillText(Number(y.toFixed(4)).toString(), labelX, this.toCanvasY(y) + 4);
    }
    ctx.restore();
  }

  plotFunction(fn, options = {}) {
    const {
      color = '#0f766e',
      lineWidth = 2.2,
      dashed = false,
      xMin = this.view.xMin,
      xMax = this.view.xMax,
      samples = 600
    } = options;

    const ctx = this.ctx;
    const dx = (xMax - xMin) / samples;
    const ySpan = this.view.yMax - this.view.yMin;

    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    if (dashed) ctx.setLineDash([6, 4]);

    let penDown = false;
    let prevY = null;

    ctx.beginPath();
    for (let i = 0; i <= samples; i++) {
      const x = xMin + i * dx;
      const y = fn(x);
      if (!Number.isFinite(y)) {
        penDown = false;
        prevY = null;
        continue;
      }
      // Break stroke across vertical asymptotes / large jumps
      if (prevY !== null && Math.abs(y - prevY) > ySpan * 0.85) {
        penDown = false;
      }
      const px = this.toCanvasX(x);
      const py = this.toCanvasY(y);
      if (!penDown) {
        ctx.moveTo(px, py);
        penDown = true;
      } else {
        ctx.lineTo(px, py);
      }
      prevY = y;
    }
    ctx.stroke();
    ctx.restore();
  }

  drawVerticalAsymptote(x, label = '', color = '#dc2626') {
    const px = this.toCanvasX(x);
    if (px < 0 || px > this.width) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.4;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.moveTo(px, 0);
    ctx.lineTo(px, this.height);
    ctx.stroke();
    if (label) {
      ctx.fillStyle = color;
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.fillText(label, px + 5, 16);
    }
    ctx.restore();
  }

  drawHorizontalAsymptote(y, label = '', color = '#dc2626') {
    const py = this.toCanvasY(y);
    if (py < 0 || py > this.height) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.4;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.moveTo(0, py);
    ctx.lineTo(this.width, py);
    ctx.stroke();
    if (label) {
      ctx.fillStyle = color;
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.fillText(label, 8, py - 6);
    }
    ctx.restore();
  }

  drawObliqueAsymptote(m, c, label = '', color = '#dc2626') {
    this.plotFunction((x) => m * x + c, { color, lineWidth: 1.4, dashed: true, samples: 2 });
    if (label) {
      const ctx = this.ctx;
      ctx.save();
      ctx.fillStyle = color;
      ctx.font = 'bold 11px system-ui, sans-serif';
      const lx = this.view.xMax - (this.view.xMax - this.view.xMin) * 0.2;
      ctx.fillText(label, this.toCanvasX(lx), this.toCanvasY(m * lx + c) - 8);
      ctx.restore();
    }
  }

  drawPoint(x, y, options = {}) {
    const { color = '#0f172a', radius = 4.5, label = '', hollow = false } = options;
    const px = this.toCanvasX(x);
    const py = this.toCanvasY(y);
    const ctx = this.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.arc(px, py, radius, 0, Math.PI * 2);
    if (hollow) {
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = color;
      ctx.stroke();
    } else {
      ctx.fillStyle = color;
      ctx.fill();
    }
    if (label) {
      ctx.fillStyle = color;
      ctx.font = '600 11px system-ui, sans-serif';
      ctx.fillText(label, px + 8, py - 6);
    }
    ctx.restore();
  }

  shadeBetween(fnTop, fnBottom, a, b, color = 'rgba(15, 118, 110, 0.18)', samples = 200) {
    const ctx = this.ctx;
    const dx = (b - a) / samples;
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i <= samples; i++) {
      const x = a + i * dx;
      const y = fnTop(x);
      if (i === 0) ctx.moveTo(this.toCanvasX(x), this.toCanvasY(y));
      else ctx.lineTo(this.toCanvasX(x), this.toCanvasY(y));
    }
    for (let i = samples; i >= 0; i--) {
      const x = a + i * dx;
      const y = fnBottom(x);
      ctx.lineTo(this.toCanvasX(x), this.toCanvasY(y));
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  _bindEvents() {
    window.addEventListener('resize', () => {
      this.resize();
      if (this.onViewChange) this.onViewChange();
    });

    this.canvas.addEventListener('mousedown', (e) => {
      this.isDragging = true;
      this.lastMouse = { x: e.offsetX, y: e.offsetY };
    });

    window.addEventListener('mouseup', () => {
      this.isDragging = false;
    });

    this.canvas.addEventListener('mousemove', (e) => {
      if (!this.isDragging) return;
      const dxPx = e.offsetX - this.lastMouse.x;
      const dyPx = e.offsetY - this.lastMouse.y;
      this.lastMouse = { x: e.offsetX, y: e.offsetY };

      const dxMath = (dxPx / this.width) * (this.view.xMax - this.view.xMin);
      const dyMath = (dyPx / this.height) * (this.view.yMax - this.view.yMin);

      this.view.xMin -= dxMath;
      this.view.xMax -= dxMath;
      this.view.yMin += dyMath;
      this.view.yMax += dyMath;

      if (this.onViewChange) this.onViewChange();
    });

    this.canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const zoomFactor = e.deltaY < 0 ? 0.9 : 1.1;
      const mx = this.toMathX(e.offsetX);
      const my = this.toMathY(e.offsetY);

      this.view.xMin = mx + (this.view.xMin - mx) * zoomFactor;
      this.view.xMax = mx + (this.view.xMax - mx) * zoomFactor;
      this.view.yMin = my + (this.view.yMin - my) * zoomFactor;
      this.view.yMax = my + (this.view.yMax - my) * zoomFactor;

      if (this.onViewChange) this.onViewChange();
    }, { passive: false });
  }
}
