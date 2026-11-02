import type { Engine } from '../../engine';

/** Stage 提供给画布上各个覆盖层（选择框、文字编辑框）的能力 */
export interface StageControls {
  engine(): Engine | undefined;
  /** 如果正在播放：暂停，停到这一页的定格帧并立即画出来 */
  freezeForEditing(): void;
  /** 订阅"画完一帧"，返回取消订阅的函数 */
  onFrame(listener: () => void): () => void;
  /** 画面有了文档以外的变化（例如开始在画面上打字，原来的字要藏起来），暂停时也要重画一次 */
  invalidate(): void;
}
