import type { SlideStyle } from '../core/templates';

/**
 * 风格套件：一套"每种页面用什么镜头、转场、入场动画"的组合。
 * 模板 = 风格套件 + 主题色 + 节奏 + 音乐 + 示例内容。同一套件配不同颜色和内容，就是不同的模板。
 * 设计师调整风格时只改这里，所有用到这个套件的模板一起生效。
 */
export type StyleKit = Record<string, SlideStyle>;

/** 电影感：推拉、仰视、环绕，转场用穿越缩放和漏光。适合发布会 */
export const CINEMATIC: StyleKit = {
  title: { camera: { preset: 'push-in', intensity: 1.2, duration: 4 }, transition: { preset: 'black', duration: 0.8 } },
  reveal: { camera: { preset: 'low-reveal' }, transition: { preset: 'zoom' } },
  number: { camera: { preset: 'dolly-zoom', intensity: 0.8 }, transition: { preset: 'zoom' } },
  bullets: { camera: { preset: 'orbit-right', intensity: 0.6 }, transition: { preset: 'leak' } },
  team: { camera: { preset: 'crane-down', intensity: 0.7 }, transition: { preset: 'crossfade' } },
  timeline: { camera: { preset: 'truck', intensity: 0.8, duration: 4.5 }, transition: { preset: 'blur' } },
  compare: { camera: { preset: 'orbit-left', intensity: 0.7 }, transition: { preset: 'zoom' } },
  chart: { camera: { preset: 'push-in', intensity: 0.8 }, transition: { preset: 'blur' } },
  outro: { camera: { preset: 'pull-out', intensity: 0.8, duration: 5 }, transition: { preset: 'leak', duration: 1.2 } },
};

/** 沉稳：几乎不动的镜头、叠化转场、文字平稳上浮。适合路演和汇报，信息优先 */
export const STEADY: StyleKit = {
  title: { camera: { preset: 'drift', intensity: 0.8 }, transition: { preset: 'black' } },
  reveal: { camera: { preset: 'push-in', intensity: 0.5 }, transition: { preset: 'crossfade' } },
  number: { camera: { preset: 'drift' }, transition: { preset: 'crossfade' } },
  bullets: {
    camera: { preset: 'static' }, transition: { preset: 'crossfade' },
    motions: {
      title: { preset: 'rise', easing: 'soft' },
      card1: { preset: 'rise', easing: 'smooth', delay: 0.6 },
      card2: { preset: 'rise', easing: 'smooth', delay: 0.85 },
      card3: { preset: 'rise', easing: 'smooth', delay: 1.1 },
    },
  },
  team: { camera: { preset: 'drift', intensity: 0.6 }, transition: { preset: 'crossfade' } },
  timeline: { camera: { preset: 'static' }, transition: { preset: 'blur' } },
  compare: { camera: { preset: 'crane-up', intensity: 0.4 }, transition: { preset: 'crossfade' } },
  chart: { camera: { preset: 'static' }, transition: { preset: 'crossfade' } },
  outro: { camera: { preset: 'drift' }, transition: { preset: 'crossfade', duration: 1.2 } },
};

/** 动感：甩镜、横移、弹出，转场用甩镜和穿越。适合潮流新品和冲刺汇报 */
export const ENERGETIC: StyleKit = {
  title: {
    camera: { preset: 'whip', intensity: 0.8 }, transition: { preset: 'black', duration: 0.3 },
    motions: { title: { preset: 'chars-scatter', easing: 'smooth', duration: 1 } },
  },
  reveal: { camera: { preset: 'orbit-left', intensity: 1.1 }, transition: { preset: 'whip' } },
  number: { camera: { preset: 'push-in', intensity: 1.4, duration: 2.5 }, transition: { preset: 'whip' } },
  bullets: {
    camera: { preset: 'truck', intensity: 0.7, duration: 2.5 }, transition: { preset: 'zoom' },
    motions: {
      card1: { preset: 'pop', easing: 'bouncy', delay: 0.6 },
      card2: { preset: 'pop', easing: 'bouncy', delay: 0.8 },
      card3: { preset: 'pop', easing: 'bouncy', delay: 1.0 },
    },
  },
  team: { camera: { preset: 'orbit-right', intensity: 0.8 }, transition: { preset: 'whip' } },
  timeline: { camera: { preset: 'truck', duration: 3 }, transition: { preset: 'whip' } },
  compare: { camera: { preset: 'whip', intensity: 0.7 }, transition: { preset: 'zoom' } },
  chart: { camera: { preset: 'crane-up', intensity: 0.8, duration: 2.5 }, transition: { preset: 'whip' } },
  outro: { camera: { preset: 'push-in', intensity: 1.2 }, transition: { preset: 'zoom' } },
};
