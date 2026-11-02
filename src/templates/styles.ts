import type { EnterMotion } from '../core/model/types';
import type { SlideStyle } from '../core/templates';

/**
 * 动效套件：一套"每种页面用什么镜头、转场、入场动画"的组合，决定演示"怎么动"。
 * 模板 = 画面风格（怎么看，见 core/looks）+ 动效套件（怎么动）+ 主题色 + 节奏 + 音乐 + 示例内容。
 * 设计师调整动效时只改这里，所有用到这个套件的模板一起生效。
 */
export type StyleKit = Record<string, SlideStyle>;

/**
 * 列表元素（card1、card2……）的入场动画：每条比上一条晚 step 秒。
 * 按列表最多条数生成，条目多的页面后几条也是同一种动画。
 */
function staggered(prefix: string, count: number, motion: EnterMotion, start: number, step: number): Record<string, EnterMotion> {
  return Object.fromEntries(Array.from({ length: count }, (_, i) => [`${prefix}${i + 1}`, { ...motion, delay: start + i * step }]));
}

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
  section: { camera: { preset: 'push-in', intensity: 0.9 }, transition: { preset: 'black', duration: 0.8 } },
  stats: { camera: { preset: 'crane-up', intensity: 0.6 }, transition: { preset: 'zoom' } },
  quote: { camera: { preset: 'push-in', intensity: 0.6, duration: 6 }, transition: { preset: 'leak' } },
  imagetext: { camera: { preset: 'orbit-left', intensity: 0.5 }, transition: { preset: 'blur' } },
  photo: { camera: { preset: 'push-in', intensity: 0.5, duration: 6 }, transition: { preset: 'leak', duration: 1.2 } },
  pricing: { camera: { preset: 'low-reveal', intensity: 0.6 }, transition: { preset: 'zoom' } },
  contact: { camera: { preset: 'drift', intensity: 0.6 }, transition: { preset: 'crossfade' } },
  outro: { camera: { preset: 'pull-out', intensity: 0.8, duration: 5 }, transition: { preset: 'leak', duration: 1.2 } },
  // 产品主角页（发布会大字、设备样机、3D 产品）用页面自己设计的镜头，套件只定转场
  headline: { transition: { preset: 'black', duration: 0.8 } },
  device: { transition: { preset: 'zoom' } },
  product: { transition: { preset: 'leak', duration: 1.2 } },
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
      ...staggered('card', 5, { preset: 'rise', easing: 'smooth' }, 0.6, 0.25),
    },
  },
  team: { camera: { preset: 'drift', intensity: 0.6 }, transition: { preset: 'crossfade' } },
  timeline: { camera: { preset: 'static' }, transition: { preset: 'blur' } },
  compare: { camera: { preset: 'crane-up', intensity: 0.4 }, transition: { preset: 'crossfade' } },
  chart: { camera: { preset: 'static' }, transition: { preset: 'crossfade' } },
  section: { camera: { preset: 'drift', intensity: 0.6 }, transition: { preset: 'black' } },
  stats: { camera: { preset: 'static' }, transition: { preset: 'crossfade' }, motions: staggered('stat', 4, { preset: 'rise', easing: 'smooth' }, 0.6, 0.25) },
  quote: { camera: { preset: 'drift', intensity: 0.5 }, transition: { preset: 'crossfade', duration: 1 } },
  imagetext: { camera: { preset: 'static' }, transition: { preset: 'crossfade' } },
  photo: { camera: { preset: 'drift', intensity: 0.4 }, transition: { preset: 'crossfade', duration: 1 } },
  pricing: { camera: { preset: 'static' }, transition: { preset: 'crossfade' }, motions: staggered('plan', 3, { preset: 'rise', easing: 'smooth' }, 0.6, 0.3) },
  contact: { camera: { preset: 'static' }, transition: { preset: 'crossfade', duration: 1 } },
  outro: { camera: { preset: 'drift' }, transition: { preset: 'crossfade', duration: 1.2 } },
  headline: { transition: { preset: 'black' } },
  device: { transition: { preset: 'crossfade' } },
  product: { transition: { preset: 'crossfade', duration: 1 } },
};

/**
 * 答辩：在沉稳的基础上，章节页不用黑场、空白页（自己摆的图示、表格）也用叠化，
 * 整场衔接平顺，评委的注意力始终在内容上。
 */
export const BRIEFING: StyleKit = {
  ...STEADY,
  section: { camera: { preset: 'drift', intensity: 0.5 }, transition: { preset: 'crossfade' } },
  blank: { transition: { preset: 'crossfade' } },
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
      ...staggered('card', 5, { preset: 'pop', easing: 'bouncy' }, 0.6, 0.2),
    },
  },
  team: { camera: { preset: 'orbit-right', intensity: 0.8 }, transition: { preset: 'whip' } },
  timeline: { camera: { preset: 'truck', duration: 3 }, transition: { preset: 'whip' } },
  compare: { camera: { preset: 'whip', intensity: 0.7 }, transition: { preset: 'zoom' } },
  chart: { camera: { preset: 'crane-up', intensity: 0.8, duration: 2.5 }, transition: { preset: 'whip' } },
  section: { camera: { preset: 'whip', intensity: 0.7 }, transition: { preset: 'whip' }, motions: { number: { preset: 'pop', easing: 'bouncy' } } },
  stats: { camera: { preset: 'push-in', intensity: 1.2, duration: 2.5 }, transition: { preset: 'zoom' }, motions: staggered('stat', 4, { preset: 'pop', easing: 'bouncy' }, 0.5, 0.2) },
  quote: { camera: { preset: 'push-in', duration: 3 }, transition: { preset: 'whip' } },
  imagetext: { camera: { preset: 'truck', intensity: 0.7, duration: 2.5 }, transition: { preset: 'whip' } },
  photo: { camera: { preset: 'push-in', intensity: 0.9, duration: 3 }, transition: { preset: 'zoom' } },
  pricing: { camera: { preset: 'crane-up', intensity: 0.8, duration: 2.5 }, transition: { preset: 'whip' }, motions: staggered('plan', 3, { preset: 'pop', easing: 'bouncy' }, 0.5, 0.2) },
  contact: { camera: { preset: 'push-in', intensity: 0.8 }, transition: { preset: 'zoom' } },
  outro: { camera: { preset: 'push-in', intensity: 1.2 }, transition: { preset: 'zoom' } },
  headline: { transition: { preset: 'black', duration: 0.3 } },
  device: { transition: { preset: 'whip' } },
  product: { transition: { preset: 'zoom' } },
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
      ...staggered('card', 5, { preset: 'fade', easing: 'soft', duration: 1.2 }, 0.6, 0.5),
    },
  },
  team: { camera: { preset: 'drift', intensity: 0.5 }, transition: { preset: 'blur', duration: 1 } },
  timeline: { camera: { preset: 'truck', intensity: 0.5, duration: 6 }, transition: { preset: 'crossfade', duration: 1 } },
  compare: { camera: { preset: 'static' }, transition: { preset: 'crossfade', duration: 1 } },
  chart: { camera: { preset: 'drift', intensity: 0.4 }, transition: { preset: 'crossfade', duration: 1 } },
  section: {
    camera: { preset: 'push-in', intensity: 0.4, duration: 6 }, transition: { preset: 'crossfade', duration: 1.2 },
    motions: { title: { preset: 'chars-rise', easing: 'soft', delay: 0.5, duration: 1.4 } },
  },
  stats: { camera: { preset: 'drift', intensity: 0.5 }, transition: { preset: 'crossfade', duration: 1 }, motions: staggered('stat', 4, { preset: 'fade', easing: 'soft', duration: 1.2 }, 0.6, 0.4) },
  quote: {
    camera: { preset: 'push-in', intensity: 0.4, duration: 7 }, transition: { preset: 'blur', duration: 1.2 },
    motions: { quote: { preset: 'chars-rise', easing: 'soft', delay: 0.4, duration: 2 } },
  },
  imagetext: { camera: { preset: 'drift', intensity: 0.5 }, transition: { preset: 'crossfade', duration: 1 } },
  photo: { camera: { preset: 'push-in', intensity: 0.4, duration: 7 }, transition: { preset: 'crossfade', duration: 1.4 } },
  pricing: { camera: { preset: 'drift', intensity: 0.4 }, transition: { preset: 'crossfade', duration: 1 } },
  contact: { camera: { preset: 'drift', intensity: 0.4 }, transition: { preset: 'crossfade', duration: 1.2 } },
  outro: { camera: { preset: 'pull-out', intensity: 0.5, duration: 6 }, transition: { preset: 'crossfade', duration: 1.4 } },
  headline: { transition: { preset: 'black', duration: 1 } },
  device: { transition: { preset: 'crossfade', duration: 1.2 } },
  product: { transition: { preset: 'leak', duration: 1.4 } },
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
      ...staggered('card', 5, { preset: 'slide-left', easing: 'crisp', duration: 0.6 }, 0.4, 0.15),
    },
  },
  team: { camera: { preset: 'static' }, transition: { preset: 'whip', duration: 0.4 } },
  timeline: { camera: { preset: 'static' }, transition: { preset: 'whip', duration: 0.4 } },
  compare: { camera: { preset: 'static' }, transition: { preset: 'whip', duration: 0.4 } },
  chart: { camera: { preset: 'static' }, transition: { preset: 'whip', duration: 0.4 } },
  section: {
    camera: { preset: 'static' }, transition: { preset: 'black', duration: 0.3 },
    motions: { number: { preset: 'slide-right', easing: 'crisp', duration: 0.6 }, title: { preset: 'slide-left', easing: 'crisp', delay: 0.3, duration: 0.6 } },
  },
  stats: { camera: { preset: 'static' }, transition: { preset: 'whip', duration: 0.4 }, motions: staggered('stat', 4, { preset: 'slide-left', easing: 'crisp', duration: 0.6 }, 0.4, 0.15) },
  quote: { camera: { preset: 'static' }, transition: { preset: 'black', duration: 0.4 } },
  imagetext: {
    camera: { preset: 'static' }, transition: { preset: 'whip', duration: 0.4 },
    motions: { image: { preset: 'slide-right', easing: 'crisp', duration: 0.7 }, title: { preset: 'slide-left', easing: 'crisp', delay: 0.4, duration: 0.6 } },
  },
  photo: { camera: { preset: 'static' }, transition: { preset: 'black', duration: 0.3 } },
  pricing: { camera: { preset: 'static' }, transition: { preset: 'whip', duration: 0.4 }, motions: staggered('plan', 3, { preset: 'slide-left', easing: 'crisp', duration: 0.6 }, 0.4, 0.15) },
  contact: { camera: { preset: 'static' }, transition: { preset: 'whip', duration: 0.4 } },
  outro: {
    camera: { preset: 'static' }, transition: { preset: 'black', duration: 0.6 },
    motions: { logo: { preset: 'zoom-out', easing: 'crisp', duration: 0.8 } },
  },
  headline: { transition: { preset: 'black', duration: 0.4 } },
  device: { transition: { preset: 'whip', duration: 0.4 } },
  product: { transition: { preset: 'crossfade', duration: 0.5 } },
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
      ...staggered('card', 5, { preset: 'flip', easing: 'bouncy' }, 0.5, 0.25),
    },
  },
  team: {
    camera: { preset: 'crane-up', intensity: 0.6 }, transition: { preset: 'zoom' },
    motions: {
      ...staggered('member', 6, { preset: 'pop', easing: 'elastic' }, 0.5, 0.25),
    },
  },
  timeline: { camera: { preset: 'truck', intensity: 0.8, duration: 3 }, transition: { preset: 'whip' } },
  compare: { camera: { preset: 'orbit-left', intensity: 0.8 }, transition: { preset: 'zoom' } },
  chart: { camera: { preset: 'crane-up', intensity: 0.6 }, transition: { preset: 'zoom' } },
  section: { camera: { preset: 'whip', intensity: 0.5 }, transition: { preset: 'zoom' }, motions: { number: { preset: 'spin', easing: 'bouncy', duration: 1.2 } } },
  stats: { camera: { preset: 'crane-up', intensity: 0.6 }, transition: { preset: 'zoom' }, motions: staggered('stat', 4, { preset: 'pop', easing: 'elastic' }, 0.5, 0.25) },
  quote: { camera: { preset: 'push-in', intensity: 0.8 }, transition: { preset: 'zoom' }, motions: { author: { preset: 'drop', easing: 'bouncy', delay: 2 } } },
  imagetext: { camera: { preset: 'orbit-right', intensity: 0.6 }, transition: { preset: 'zoom' }, motions: { image: { preset: 'flip', easing: 'bouncy' } } },
  photo: { camera: { preset: 'push-in', intensity: 0.7 }, transition: { preset: 'zoom' } },
  pricing: { camera: { preset: 'crane-down', intensity: 0.6 }, transition: { preset: 'zoom' }, motions: staggered('plan', 3, { preset: 'flip', easing: 'bouncy' }, 0.5, 0.25) },
  contact: { camera: { preset: 'push-in', intensity: 0.6 }, transition: { preset: 'zoom' }, motions: { qr: { preset: 'pop', easing: 'elastic', delay: 1 } } },
  outro: {
    camera: { preset: 'push-in', intensity: 0.8 }, transition: { preset: 'zoom' },
    motions: { logo: { preset: 'pop', easing: 'elastic', duration: 1.2 } },
  },
  headline: { transition: { preset: 'zoom' } },
  device: { transition: { preset: 'whip' } },
  product: { transition: { preset: 'zoom' } },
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
      ...staggered('card', 5, { preset: 'push', easing: 'smooth' }, 0.5, 0.2),
    },
  },
  team: { camera: { preset: 'truck', intensity: 0.6 }, transition: { preset: 'blur' } },
  timeline: { camera: { preset: 'truck', duration: 4 }, transition: { preset: 'zoom' } },
  compare: { camera: { preset: 'dolly-zoom', intensity: 0.6 }, transition: { preset: 'blur' } },
  chart: { camera: { preset: 'truck', intensity: 0.6, duration: 3.5 }, transition: { preset: 'blur' } },
  section: {
    camera: { preset: 'dolly-zoom', intensity: 0.7 }, transition: { preset: 'blur' },
    motions: { title: { preset: 'typewriter', easing: 'crisp', delay: 0.4 } },
  },
  stats: { camera: { preset: 'truck', intensity: 0.5, duration: 3 }, transition: { preset: 'blur' }, motions: staggered('stat', 4, { preset: 'push', easing: 'smooth' }, 0.5, 0.2) },
  quote: { camera: { preset: 'dolly-zoom', intensity: 0.5 }, transition: { preset: 'blur' } },
  imagetext: { camera: { preset: 'truck', intensity: 0.6, duration: 3.5 }, transition: { preset: 'zoom' } },
  photo: { camera: { preset: 'push-in', intensity: 0.6, duration: 5 }, transition: { preset: 'blur' } },
  pricing: { camera: { preset: 'dolly-zoom', intensity: 0.5 }, transition: { preset: 'blur' }, motions: staggered('plan', 3, { preset: 'push', easing: 'smooth' }, 0.5, 0.2) },
  contact: { camera: { preset: 'truck', intensity: 0.5 }, transition: { preset: 'zoom' } },
  outro: { camera: { preset: 'dolly-zoom', intensity: 0.8 }, transition: { preset: 'zoom' } },
  headline: { transition: { preset: 'blur' } },
  device: { transition: { preset: 'zoom' } },
  product: { transition: { preset: 'blur' } },
};
