/**
 * 编辑预览的清晰度自动调节：普通笔记本（集成显卡、高分屏）带不动 3D 和辉光时，先降低渲染分辨率保证流畅，
 * 一直很流畅就慢慢升回来。只影响编辑器里的预览，放映和导出不受影响。
 *
 * 按播放时的帧间隔判断（显卡的工作是异步的，只有帧间隔能反映真实负担）。
 */

/** 清晰度档位：渲染分辨率是屏幕像素的多少倍 */
const STEPS = [1, 0.85, 0.7, 0.55] as const;
/** 平均帧间隔超过这么多秒（约 40 帧/秒以下）就降一档 */
const SLOW = 1 / 40;
/** 平均帧间隔低于这么多秒（约 55 帧/秒以上）才考虑升一档 */
const FAST = 1 / 55;
/** 降档看最近这么多帧，升档要连续这么多帧都快（升得慢、降得快，免得来回跳） */
const DOWN_WINDOW = 30;
const UP_WINDOW = 240;
/** 切过一档后，至少等这么多帧再判断（换分辨率本身会卡一下） */
const SETTLE = 20;

export class RenderQuality {
  private step = 0;
  private frames: number[] = [];
  private fastRun = 0;
  private cooldown = SETTLE;

  /** 当前的分辨率倍数 */
  get scale(): number {
    return STEPS[this.step];
  }

  /**
   * 记一帧的帧间隔（秒）。返回 true 表示档位变了，调用方要按新的 scale 重设画布大小。
   * 切到别的标签页回来时第一帧间隔很长，不算数。
   */
  sample(dt: number): boolean {
    if (dt <= 0 || dt > 0.5) return false;
    if (this.cooldown > 0) { this.cooldown--; return false; }
    this.frames.push(dt);
    if (this.frames.length > DOWN_WINDOW) this.frames.shift();
    this.fastRun = dt < FAST ? this.fastRun + 1 : 0;
    const avg = this.frames.reduce((a, b) => a + b, 0) / this.frames.length;
    if (this.frames.length >= DOWN_WINDOW && avg > SLOW && this.step < STEPS.length - 1) return this.change(1);
    if (this.fastRun >= UP_WINDOW && this.step > 0) return this.change(-1);
    return false;
  }

  private change(dir: 1 | -1): boolean {
    this.step += dir;
    this.frames = [];
    this.fastRun = 0;
    this.cooldown = SETTLE;
    return true;
  }
}
