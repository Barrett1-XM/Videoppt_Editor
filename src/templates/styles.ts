import type { SlideStyle } from '../core/templates';

/**
 * 动效套件：一套"每种页面用什么镜头、转场、入场动画"的组合，决定演示"怎么动"。
 * 模板 = 画面风格（怎么看，见 core/looks）+ 动效套件（怎么动）+ 主题色 + 节奏 + 音乐 + 示例内容。
 * 设计师调整动效时只改这里，所有用到这个套件的模板一起生效。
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

/** 优雅：缓慢推近、叠化与模糊转场，文字逐字浮现、缩小落定。适合杂志感、生活方式、水墨 */
export const ELEGANT: StyleKit = {
  title: {
    camera: { preset: 'push-in', intensity: 0.5, duration: 6 }, transition: { preset: 'crossfade', duration: 1.2 },
    motions: { title: { preset: 'chars-rise', easing: 'soft', duration: 1.6 }, subtitle: { preset: 'fade', delay: 1.8, duration: 1.2 } },
  },
  reveal: {
    camera: { preset: 'drift', intensity: 0.7 }, transition: { preset: 'blur', duration: 1 },
    motions: { product: { preset: 'zoom-out', easing: 'heavy', duration: 1.6 } },
  },
  number: {
    camera: { preset: 'push-in', intensity: 0.4, duration: 5 }, transition: { preset: 'crossfade', duration: 1 },
    motions: { number: { preset: 'zoom-out', easing: 'heavy', duration: 1.4 } },
  },
  bullets: {
    camera: { preset: 'drift', intensity: 0.5 }, transition: { preset: 'crossfade', duration: 1 },
    motions: {
      card1: { preset: 'fade', easing: 'soft', delay: 0.6, duration: 1.2 },
      card2: { preset: 'fade', easing: 'soft', delay: 1.1, duration: 1.2 },
      card3: { preset: 'fade', easing: 'soft', delay: 1.6, duration: 1.2 },
    },
  },
  team: { camera: { preset: 'drift', intensity: 0.5 }, transition: { preset: 'blur', duration: 1 } },
  timeline: { camera: { preset: 'truck', intensity: 0.5, duration: 6 }, transition: { preset: 'crossfade', duration: 1 } },
  compare: { camera: { preset: 'static' }, transition: { preset: 'crossfade', duration: 1 } },
  chart: { camera: { preset: 'drift', intensity: 0.4 }, transition: { preset: 'crossfade', duration: 1 } },
  outro: { camera: { preset: 'pull-out', intensity: 0.5, duration: 6 }, transition: { preset: 'crossfade', duration: 1.4 } },
};

/** 利落：镜头不动，横向滑入、干脆的转场，像剪辑过的短片。适合极简、商务、黑白 */
export const SNAPPY: StyleKit = {
  title: {
    camera: { preset: 'static' }, transition: { preset: 'black', duration: 0.3 },
    motions: { title: { preset: 'slide-left', easing: 'crisp', duration: 0.6 }, subtitle: { preset: 'slide-left', easing: 'crisp', delay: 0.5, duration: 0.6 } },
  },
  reveal: {
    camera: { preset: 'static' }, transition: { preset: 'whip', duration: 0.4 },
    motions: { title: { preset: 'slide-left', easing: 'crisp', delay: 0.5, duration: 0.6 }, product: { preset: 'slide-right', easing: 'crisp', duration: 0.7 } },
  },
  number: {
    camera: { preset: 'static' }, transition: { preset: 'whip', duration: 0.4 },
    motions: { number: { preset: 'slide-left', easing: 'crisp', duration: 0.6 }, caption: { preset: 'slide-left', easing: 'crisp', delay: 0.6, duration: 0.6 } },
  },
  bullets: {
    camera: { preset: 'static' }, transition: { preset: 'whip', duration: 0.4 },
    motions: {
      title: { preset: 'slide-left', easing: 'crisp', duration: 0.6 },
      card1: { preset: 'slide-left', easing: 'crisp', delay: 0.4, duration: 0.6 },
      card2: { preset: 'slide-left', easing: 'crisp', delay: 0.55, duration: 0.6 },
      card3: { preset: 'slide-left', easing: 'crisp', delay: 0.7, duration: 0.6 },
    },
  },
  team: { camera: { preset: 'static' }, transition: { preset: 'whip', duration: 0.4 } },
  timeline: { camera: { preset: 'static' }, transition: { preset: 'whip', duration: 0.4 } },
  compare: { camera: { preset: 'static' }, transition: { preset: 'whip', duration: 0.4 } },
  chart: { camera: { preset: 'static' }, transition: { preset: 'whip', duration: 0.4 } },
  outro: {
    camera: { preset: 'static' }, transition: { preset: 'black', duration: 0.6 },
    motions: { logo: { preset: 'zoom-out', easing: 'crisp', duration: 0.8 } },
  },
};

/** 活泼：弹出、翻转、旋入，镜头跟着跳。适合潮玩、团队、轻松的场合 */
export const PLAYFUL: StyleKit = {
  title: {
    camera: { preset: 'whip', intensity: 0.6 }, transition: { preset: 'zoom' },
    motions: { title: { preset: 'pop', easing: 'elastic', duration: 1.2 }, subtitle: { preset: 'drop', easing: 'bouncy', delay: 1 } },
  },
  reveal: {
    camera: { preset: 'orbit-right', intensity: 0.8 }, transition: { preset: 'zoom' },
    motions: { product: { preset: 'spin', easing: 'bouncy', duration: 1.2 } },
  },
  number: {
    camera: { preset: 'push-in', intensity: 1.2, duration: 2 }, transition: { preset: 'zoom' },
    motions: { number: { preset: 'pop', easing: 'elastic', duration: 1.2 } },
  },
  bullets: {
    camera: { preset: 'crane-down', intensity: 0.6 }, transition: { preset: 'zoom' },
    motions: {
      card1: { preset: 'flip', easing: 'bouncy', delay: 0.5 },
      card2: { preset: 'flip', easing: 'bouncy', delay: 0.75 },
      card3: { preset: 'flip', easing: 'bouncy', delay: 1 },
    },
  },
  team: {
    camera: { preset: 'crane-up', intensity: 0.6 }, transition: { preset: 'zoom' },
    motions: {
      member1: { preset: 'pop', easing: 'elastic', delay: 0.5 },
      member2: { preset: 'pop', easing: 'elastic', delay: 0.75 },
      member3: { preset: 'pop', easing: 'elastic', delay: 1 },
    },
  },
  timeline: { camera: { preset: 'truck', intensity: 0.8, duration: 3 }, transition: { preset: 'whip' } },
  compare: { camera: { preset: 'orbit-left', intensity: 0.8 }, transition: { preset: 'zoom' } },
  chart: { camera: { preset: 'crane-up', intensity: 0.6 }, transition: { preset: 'zoom' } },
  outro: {
    camera: { preset: 'push-in', intensity: 0.8 }, transition: { preset: 'zoom' },
    motions: { logo: { preset: 'pop', easing: 'elastic', duration: 1.2 } },
  },
};

/** 科技：横移、变焦推拉，标题打字机出现，模糊和穿越转场。适合硬科技、数据汇报 */
export const TECH: StyleKit = {
  title: {
    camera: { preset: 'dolly-zoom', intensity: 0.8, duration: 5 }, transition: { preset: 'blur' },
    motions: { title: { preset: 'typewriter', easing: 'crisp', duration: 1.4 } },
  },
  reveal: { camera: { preset: 'truck', intensity: 0.8, duration: 4 }, transition: { preset: 'zoom' } },
  number: {
    camera: { preset: 'dolly-zoom', intensity: 0.6 }, transition: { preset: 'blur' },
    motions: { caption: { preset: 'typewriter', easing: 'crisp', delay: 2 } },
  },
  bullets: {
    camera: { preset: 'truck', intensity: 0.6, duration: 3 }, transition: { preset: 'blur' },
    motions: {
      title: { preset: 'typewriter', easing: 'crisp' },
      card1: { preset: 'push', easing: 'smooth', delay: 0.5 },
      card2: { preset: 'push', easing: 'smooth', delay: 0.7 },
      card3: { preset: 'push', easing: 'smooth', delay: 0.9 },
    },
  },
  team: { camera: { preset: 'truck', intensity: 0.6 }, transition: { preset: 'blur' } },
  timeline: { camera: { preset: 'truck', duration: 4 }, transition: { preset: 'zoom' } },
  compare: { camera: { preset: 'dolly-zoom', intensity: 0.6 }, transition: { preset: 'blur' } },
  chart: { camera: { preset: 'truck', intensity: 0.6, duration: 3.5 }, transition: { preset: 'blur' } },
  outro: { camera: { preset: 'dolly-zoom', intensity: 0.8 }, transition: { preset: 'zoom' } },
};
