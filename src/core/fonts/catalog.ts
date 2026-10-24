/**
 * 字体目录（纯数据）。演示画面里的文字都从这里选字体，界面本身的字体不受影响。
 * 网络字体全部是可免费商用的开源字体（SIL OFL），按需加载：只下载页面上真正用到的字。
 * 加载方式和字体文件的来源在 engine/fonts.ts。
 */

export type FontKind = 'sans' | 'serif' | 'brush' | 'display';

export interface FontDef {
  id: string;
  label: string;
  kind: FontKind;
  /** 网络字体的 font-family 名；没有 = 直接用系统字体 */
  family?: string;
  /** 有的字重。请求的字重没有时取最接近的，避免浏览器"假粗体" */
  weights: readonly number[];
  /** Google Fonts css2 接口的 family 参数（也是自建字体服务的约定格式） */
  source?: string;
}

export const SANS_STACK = '"PingFang SC","Microsoft YaHei","Noto Sans SC","Noto Sans CJK SC","Source Han Sans SC",system-ui,sans-serif';
export const SERIF_STACK = '"Songti SC","STSong","Noto Serif SC","Noto Serif CJK SC","Source Han Serif SC","SimSun",serif';

export const DEFAULT_FONT = 'system';

export const FONT_KINDS: readonly { id: FontKind; label: string }[] = [
  { id: 'sans', label: '黑体' },
  { id: 'serif', label: '宋体' },
  { id: 'brush', label: '书法' },
  { id: 'display', label: '创意' },
];

export const FONTS: readonly FontDef[] = [
  { id: 'system', label: '系统黑体', kind: 'sans', weights: [300, 400, 500, 600, 700, 800, 900] },
  { id: 'noto-sans', label: '思源黑体', kind: 'sans', family: 'Noto Sans SC', weights: [200, 300, 400, 500, 700, 900], source: 'Noto+Sans+SC:wght@200;300;400;500;700;900' },
  { id: 'noto-serif', label: '思源宋体', kind: 'serif', family: 'Noto Serif SC', weights: [300, 400, 600, 700, 900], source: 'Noto+Serif+SC:wght@300;400;600;700;900' },
  { id: 'zcool-xiaowei', label: '站酷小薇', kind: 'serif', family: 'ZCOOL XiaoWei', weights: [400], source: 'ZCOOL+XiaoWei' },
  { id: 'mashanzheng', label: '马善政楷书', kind: 'brush', family: 'Ma Shan Zheng', weights: [400], source: 'Ma+Shan+Zheng' },
  { id: 'zhimangxing', label: '志莽行书', kind: 'brush', family: 'Zhi Mang Xing', weights: [400], source: 'Zhi+Mang+Xing' },
  { id: 'longcang', label: '龙藏手写', kind: 'brush', family: 'Long Cang', weights: [400], source: 'Long+Cang' },
  { id: 'zcool-qingke', label: '站酷黄油体', kind: 'display', family: 'ZCOOL QingKe HuangYou', weights: [400], source: 'ZCOOL+QingKe+HuangYou' },
  { id: 'zcool-kuaile', label: '站酷快乐体', kind: 'display', family: 'ZCOOL KuaiLe', weights: [400], source: 'ZCOOL+KuaiLe' },
];

export const findFont = (id: unknown): FontDef | undefined => FONTS.find((f) => f.id === id);
export const requireFont = (id: unknown): FontDef => findFont(id) ?? findFont(DEFAULT_FONT)!;

/** CSS font-family：网络字体在前，系统字体兜底（离线或加载失败时仍然能显示） */
export function fontStack(f: FontDef): string {
  const fallback = f.kind === 'serif' ? SERIF_STACK : SANS_STACK;
  return f.family ? `"${f.family}",${fallback}` : fallback;
}

/** 这个字体最接近请求字重的可用字重 */
export function nearestWeight(f: FontDef, weight: number): number {
  return f.weights.reduce((best, w) => (Math.abs(w - weight) < Math.abs(best - weight) ? w : best), f.weights[0]);
}
