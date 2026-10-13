import type { Presentation, Slide } from '../model/types';
import { createPresentation, createSlide } from '../model/factory';
import { samplePresentation } from './samples';

/**
 * 大纲导入：把一段纯文字大纲变成整份演示（规则匹配，不依赖 AI）。
 * 以后接入 AI 时，AI 只需要产出同样的 Presentation 结构，编辑器其他部分不用改。
 */

export const OUTLINE_EXAMPLE = `NOVA X1 发布会
副标题：2026 秋季发布会
产品：全新 NOVA X1 | 一体成型航空铝机身
续航 48 小时 | 一次充电用两天
亮点：三大突破
- 一英寸大底：进光量提升 2.3 倍
- 自研芯片：每秒 40 万亿次运算
- 双日续航：两天一充
对比：影像性能 上一代 40 vs NOVA X1 100 分
结尾：NOVA | 未来，此刻开始`;

const stripTag = (s: string) => s.replace(/^(产品|亮点|要点|对比|结尾|数字|标题)\s*[:：]\s*/, '').trim();
const splitBar = (s: string) => s.split(/\s*[|｜]\s*/);

/**
 * 从一段纯文字大纲生成整套演示（规则匹配，不依赖 AI）：
 * 第一行 → 黑场大字；含 vs 的行 → 对比；以 - 开头的行 → 要点三连；
 * 含数字的行 → 数字滚动；"结尾：" → Logo 收尾；其他 → 产品亮相。
 */
export function presentationFromOutline(text: string, accent: string): Presentation {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const scenes: Slide[] = [];
  let i = 0;
  let deckTitle = '我的发布会';
  if (lines.length) {
    deckTitle = stripTag(lines[0]);
    const t = createSlide('title', { title: deckTitle, subtitle: '' });
    i = 1;
    if (lines[1] && /^副标题\s*[:：]/.test(lines[1])) { t.props.subtitle = lines[1].replace(/^副标题\s*[:：]\s*/, ''); i = 2; }
    scenes.push(t);
  }
  while (i < lines.length) {
    const line = lines[i];
    const isBullet = (s?: string) => !!s && /^[-•·*]\s*/.test(s);
    // 要点：一个标题行 + 后面的 - 列表，或直接是列表
    if (isBullet(lines[i + 1]) || isBullet(line)) {
      let title = '';
      if (!isBullet(line)) { title = stripTag(line); i++; }
      const items: string[] = [];
      while (i < lines.length && isBullet(lines[i]) && items.length < 3) items.push(lines[i++].replace(/^[-•·*]\s*/, ''));
      const props: Record<string, string> = { title, h1: '', d1: '', h2: '', d2: '', h3: '', d3: '' };
      items.forEach((it, k) => {
        const [h, ...d] = it.split(/[:：]/);
        props['h' + (k + 1)] = h.trim();
        props['d' + (k + 1)] = d.join('：').trim();
      });
      scenes.push(createSlide('bullets', props));
      continue;
    }
    i++;
    const body = stripTag(line);
    const vs = body.match(/^(.*?)\s*([\d.]+)\s*(?:vs|VS|对比|→)\s*(.*?)\s*([\d.]+)\s*(\S*)$/);
    if (vs) {
      const [, left, lv, right, rv, unit] = vs;
      const words = left.split(/\s+/);
      const leftLabel = words.length > 1 ? words.pop()! : left;
      scenes.push(createSlide('compare', {
        title: words.length ? words.join(' ') : '对比', leftLabel, leftValue: Number(lv), rightLabel: right, rightValue: Number(rv), unit,
      }));
      continue;
    }
    if (/^(结尾|谢谢|感谢)/.test(line) || i === lines.length) {
      const [brand, slogan = ''] = splitBar(body);
      if (/^(结尾|谢谢|感谢)/.test(line) || !/\d/.test(body)) {
        scenes.push(createSlide('outro', { brand, slogan }));
        continue;
      }
    }
    const [main, extra = ''] = splitBar(body);
    // 型号里的数字（如 X1）不算；"产品："开头的行一律做产品亮相
    const num = /^产品\s*[:：]/.test(line) ? null : main.match(/^(.*?)(?<![A-Za-z\d])(\d[\d,]*(?:\.\d+)?)(?![A-Za-z])\s*([^\s\d]{0,4})(.*)$/);
    if (num) {
      const [, before, n, unit, after] = num;
      const value = Number(n.replace(/,/g, ''));
      const decimals = (n.split('.')[1] ?? '').length;
      const caption = [before.trim() + after.trim(), extra].filter(Boolean).join(' · ');
      scenes.push(createSlide('number', { prefix: '', value, decimals, unit, caption }));
      continue;
    }
    scenes.push(createSlide('reveal', { title: main, subtitle: extra, image: '' }));
  }
  if (!scenes.length) return samplePresentation();
  return createPresentation({ title: deckTitle, theme: { accent }, slides: scenes });
}
