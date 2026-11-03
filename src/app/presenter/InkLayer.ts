import { PEN_COLOR, PEN_WIDTH, type ScreenPoint, type ShowTools } from './showTools';

/**
 * 盖在放映画布上的一层：画笔画的线、激光点、黑屏 / 白屏。
 *
 * 用普通 DOM 写（不是 React），因为观众窗口是另开的空白窗口，没有这边的样式表和 React，
 * 所以样式都写在元素上。每个画面一层，都按同一份 ShowTools 画；input 为 true 的那层接收鼠标（画线、激光点），
 * 没拿工具时不接收，点击照样落到画布上翻页。
 */
export class InkLayer {
  private readonly blankCover: HTMLDivElement;
  private readonly ink: HTMLCanvasElement;
  private readonly dot: HTMLDivElement;
  private readonly off: (() => void)[] = [];
  private drawing = false;
  /** 这一层接收鼠标（画线、激光点） */
  private inputOn = false;

  constructor(private readonly slide: HTMLCanvasElement, private readonly tools: ShowTools, input: boolean) {
    const box = slide.parentElement!;
    const d = slide.ownerDocument;
    if (getComputedStyle(box).position === 'static') box.style.position = 'relative';
    this.blankCover = d.createElement('div');
    Object.assign(this.blankCover.style, { position: 'absolute', inset: '0', display: 'none', pointerEvents: 'none', zIndex: '1' });
    this.ink = d.createElement('canvas');
    Object.assign(this.ink.style, { position: 'absolute', pointerEvents: 'none', zIndex: '2', touchAction: 'none' });
    this.dot = d.createElement('div');
    Object.assign(this.dot.style, {
      position: 'absolute', width: '14px', height: '14px', margin: '-7px 0 0 -7px', borderRadius: '50%', pointerEvents: 'none', zIndex: '3',
      background: 'radial-gradient(circle, #fff 0 18%, #ff2a1f 32%, rgb(255 42 31 / .55) 55%, rgb(255 42 31 / 0) 72%)',
      boxShadow: '0 0 14px 4px rgb(255 42 31 / .55)', display: 'none',
    });
    box.append(this.blankCover, this.ink, this.dot);

    const ro = new (d.defaultView ?? window).ResizeObserver(() => this.layout());
    ro.observe(slide);
    ro.observe(box);
    this.off.push(() => ro.disconnect(), tools.onChange(() => this.paint()));
    if (input) this.listen();
    this.layout();
  }

  /** 墨迹层对齐画布（画布居中、按比例留黑边，位置由 fitEngine 定） */
  private layout() {
    const { offsetLeft: x, offsetTop: y, offsetWidth: w, offsetHeight: h } = this.slide;
    Object.assign(this.ink.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` });
    const dpr = Math.min(this.slide.ownerDocument.defaultView?.devicePixelRatio ?? 1, 2);
    this.ink.width = Math.max(1, Math.round(w * dpr));
    this.ink.height = Math.max(1, Math.round(h * dpr));
    this.paint();
  }

  /** 按工具状态重画 */
  private paint() {
    const t = this.tools;
    this.blankCover.style.display = t.blank ? 'block' : 'none';
    this.blankCover.style.background = t.blank === 'white' ? '#fff' : '#000';
    this.ink.style.pointerEvents = this.inputOn && t.tool !== 'none' ? 'auto' : 'none';
    this.ink.style.cursor = t.tool === 'pen' ? 'crosshair' : t.tool === 'laser' ? 'none' : '';
    const g = this.ink.getContext('2d')!;
    const { width: w, height: h } = this.ink;
    g.clearRect(0, 0, w, h);
    g.strokeStyle = PEN_COLOR;
    g.lineWidth = Math.max(1.5, PEN_WIDTH * w);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    for (const s of t.strokes) {
      g.beginPath();
      s.points.forEach(([x, y], i) => (i ? g.lineTo(x * w, y * h) : g.moveTo(x * w, y * h)));
      if (s.points.length === 1) g.lineTo(s.points[0][0] * w + 0.1, s.points[0][1] * h);
      g.stroke();
    }
    if (t.laser) {
      this.dot.style.display = 'block';
      this.dot.style.left = `${this.slide.offsetLeft + t.laser[0] * this.slide.offsetWidth}px`;
      this.dot.style.top = `${this.slide.offsetTop + t.laser[1] * this.slide.offsetHeight}px`;
    } else {
      this.dot.style.display = 'none';
    }
  }

  private listen() {
    this.inputOn = true;
    const at = (e: PointerEvent): ScreenPoint => {
      const r = this.ink.getBoundingClientRect();
      const c = (v: number) => Math.min(1, Math.max(0, v));
      return [c((e.clientX - r.left) / r.width), c((e.clientY - r.top) / r.height)];
    };
    const down = (e: PointerEvent) => {
      if (this.tools.tool !== 'pen' || e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      this.drawing = true;
      this.ink.setPointerCapture(e.pointerId);
      this.tools.beginStroke(at(e));
    };
    const move = (e: PointerEvent) => {
      if (this.tools.tool === 'laser') this.tools.setLaser(at(e));
      else if (this.drawing) this.tools.extendStroke(at(e));
    };
    const up = () => { this.drawing = false; };
    const leave = () => this.tools.setLaser(null);
    // 拿着工具时点击不翻页
    const click = (e: MouseEvent) => e.stopPropagation();
    this.ink.addEventListener('pointerdown', down);
    this.ink.addEventListener('pointermove', move);
    this.ink.addEventListener('pointerup', up);
    this.ink.addEventListener('pointercancel', up);
    this.ink.addEventListener('pointerleave', leave);
    this.ink.addEventListener('click', click);
    this.off.push(() => {
      this.ink.removeEventListener('pointerdown', down);
      this.ink.removeEventListener('pointermove', move);
      this.ink.removeEventListener('pointerup', up);
      this.ink.removeEventListener('pointercancel', up);
      this.ink.removeEventListener('pointerleave', leave);
      this.ink.removeEventListener('click', click);
    });
  }

  dispose() {
    this.off.forEach((f) => f());
    this.blankCover.remove();
    this.ink.remove();
    this.dot.remove();
  }
}
