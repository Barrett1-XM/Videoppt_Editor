import type { Build, MotionLevel, Slide } from '../../../core/model/types';
import { scheduleBuilds, type ScheduledBuild } from '../../../core/builds';
import { objectIdOf } from '../../../core/objects/items';
import { esc } from './xml';

/**
 * 点击动画写成 PowerPoint 自己的动画（<p:timing>），在 PowerPoint、WPS 里放映时照样一下一下点出来，
 * 也能在它们的动画窗格里继续改。
 *
 * 只有转成 PowerPoint 对象的自由元素能带动画；效果元素画在背景图里，它们的点击动画不导出。
 * 组合里的单个元素也不导出（PowerPoint 只能给整个组合加动画）。
 *
 * 效果尽量对上 PowerPoint 的同类动画：淡入淡出、浮入、飞入飞出、缩放、放大缩小、透明、陀螺旋……
 * 对不上的退回淡入淡出。静态强度下全部换成"出现 / 消失"，不做动作。
 */

/** PowerPoint 用的时间（毫秒）：动画时间按整体节奏换回真实时间 */
const ms = (seconds: number, pace: number) => Math.max(1, Math.round((seconds / pace) * 1000));

interface Target {
  spid: number;
  /** 形状里有文字框（文本框、形状），要写 bldP */
  text: boolean;
}

/** 每个能写动画的自由元素的形状 id */
export function buildTargets(slide: Slide, shapeIds: ReadonlyMap<string, number>): Map<string, Target> {
  const out = new Map<string, Target>();
  for (const o of slide.objects ?? []) {
    const spid = shapeIds.get(o.id);
    if (!spid || o.group) continue;
    out.set(`obj:${o.id}`, { spid, text: o.kind === 'text' || o.kind === 'shape' });
  }
  return out;
}

/** 一个动画节点的 id 计数（整个 timing 里唯一） */
class Ids {
  private n = 0;
  next() { return ++this.n; }
}

const tgt = (spid: number) => `<p:tgtEl><p:spTgt spid="${spid}"/></p:tgtEl>`;
const cBhvr = (ids: Ids, spid: number, dur: number | string, extra = '', attr?: string) =>
  `<p:cBhvr${attr ? ' additive="base"' : ''}><p:cTn id="${ids.next()}" dur="${dur}" fill="hold"${extra}/>${tgt(spid)}`
  + `${attr ? `<p:attrNameLst><p:attrName>${attr}</p:attrName></p:attrNameLst>` : ''}</p:cBhvr>`;

/** 立即设一个属性（显示 / 隐藏、透明度） */
const setAttr = (ids: Ids, spid: number, attr: string, val: string, delay = 0) =>
  `<p:set><p:cBhvr><p:cTn id="${ids.next()}" dur="1" fill="hold"><p:stCondLst><p:cond delay="${delay}"/></p:stCondLst></p:cTn>${tgt(spid)}`
  + `<p:attrNameLst><p:attrName>${attr}</p:attrName></p:attrNameLst></p:cBhvr><p:to><p:strVal val="${esc(val)}"/></p:to></p:set>`;

/** 从 from 动到 to（PowerPoint 的公式值，例如 #ppt_y+.1） */
const animProp = (ids: Ids, spid: number, dur: number, attr: string, from: string, to: string) =>
  `<p:anim calcmode="lin" valueType="num">${cBhvr(ids, spid, dur, '', attr)}<p:tavLst>`
  + `<p:tav tm="0"><p:val><p:strVal val="${from}"/></p:val></p:tav><p:tav tm="100000"><p:val><p:strVal val="${to}"/></p:val></p:tav></p:tavLst></p:anim>`;

const fadeFilter = (ids: Ids, spid: number, dur: number, dir: 'in' | 'out') =>
  `<p:animEffect transition="${dir}" filter="fade">${cBhvr(ids, spid, dur)}</p:animEffect>`;

interface Effect {
  presetID: number;
  presetClass: 'entr' | 'exit' | 'emph';
  subtype: number;
  body: string;
}

/** 出现 */
function enterEffect(ids: Ids, s: ScheduledBuild, spid: number, dur: number, still: boolean): Effect {
  const show = setAttr(ids, spid, 'style.visibility', 'visible');
  if (still) return { presetID: 1, presetClass: 'entr', subtype: 0, body: show };
  const move = (attr: string, from: string, to: string) => animProp(ids, spid, dur, attr, from, to);
  switch (s.preset) {
    case 'rise': case 'chars-rise':
      return { presetID: 42, presetClass: 'entr', subtype: 0, body: show + fadeFilter(ids, spid, dur, 'in') + move('ppt_x', '#ppt_x', '#ppt_x') + move('ppt_y', '#ppt_y+.1', '#ppt_y') };
    case 'drop':
      return { presetID: 47, presetClass: 'entr', subtype: 0, body: show + fadeFilter(ids, spid, dur, 'in') + move('ppt_x', '#ppt_x', '#ppt_x') + move('ppt_y', '#ppt_y-.1', '#ppt_y') };
    case 'slide-left':
      return { presetID: 2, presetClass: 'entr', subtype: 8, body: show + move('ppt_x', '0-#ppt_w/2', '#ppt_x') + move('ppt_y', '#ppt_y', '#ppt_y') };
    case 'slide-right':
      return { presetID: 2, presetClass: 'entr', subtype: 2, body: show + move('ppt_x', '1+#ppt_w/2', '#ppt_x') + move('ppt_y', '#ppt_y', '#ppt_y') };
    case 'zoom-in': case 'pop': case 'push': case 'spin':
      return { presetID: 53, presetClass: 'entr', subtype: 16, body: show + move('ppt_w', '0', '#ppt_w') + move('ppt_h', '0', '#ppt_h') + fadeFilter(ids, spid, dur, 'in') };
    default:
      return { presetID: 10, presetClass: 'entr', subtype: 0, body: show + fadeFilter(ids, spid, dur, 'in') };
  }
}

/** 消失：动作做完再隐藏 */
function exitEffect(ids: Ids, s: ScheduledBuild, spid: number, dur: number, still: boolean): Effect {
  const hide = setAttr(ids, spid, 'style.visibility', 'hidden', still ? 0 : dur - 1);
  if (still) return { presetID: 1, presetClass: 'exit', subtype: 0, body: hide };
  const move = (attr: string, from: string, to: string) => animProp(ids, spid, dur, attr, from, to);
  switch (s.preset) {
    case 'slide-left':
      return { presetID: 2, presetClass: 'exit', subtype: 8, body: move('ppt_x', 'ppt_x', '0-ppt_w/2') + move('ppt_y', 'ppt_y', 'ppt_y') + hide };
    case 'slide-right':
      return { presetID: 2, presetClass: 'exit', subtype: 2, body: move('ppt_x', 'ppt_x', '1+ppt_w/2') + move('ppt_y', 'ppt_y', 'ppt_y') + hide };
    case 'zoom-in': case 'pop':
      return { presetID: 53, presetClass: 'exit', subtype: 16, body: move('ppt_w', 'ppt_w', '0') + move('ppt_h', 'ppt_h', '0') + fadeFilter(ids, spid, dur, 'out') + hide };
    default:
      return { presetID: 10, presetClass: 'exit', subtype: 0, body: fadeFilter(ids, spid, dur, 'out') + hide };
  }
}

/** 强调 */
function emphasisEffect(ids: Ids, s: ScheduledBuild, spid: number, dur: number, still: boolean): Effect | null {
  const scale = (pct: number, d: number, extra = '') =>
    `<p:animScale>${cBhvr(ids, spid, d, extra)}<p:by x="${pct * 1000}" y="${pct * 1000}"/></p:animScale>`;
  switch (s.preset) {
    case 'dim':
      return { presetID: 9, presetClass: 'emph', subtype: 0, body: setAttr(ids, spid, 'style.opacity', '0.3') };
    case 'grow':
      return { presetID: 6, presetClass: 'emph', subtype: 0, body: scale(118, still ? 1 : dur) };
    case 'pulse':
      return still ? null : { presetID: 26, presetClass: 'emph', subtype: 0, body: scale(112, Math.max(1, Math.round(dur / 2)), ' autoRev="1"') };
    case 'spin':
      return still ? null : { presetID: 8, presetClass: 'emph', subtype: 0, body: `<p:animRot by="21600000">${cBhvr(ids, spid, dur)}</p:animRot>` };
    case 'shake':
      return still ? null : {
        presetID: 32, presetClass: 'emph', subtype: 0,
        body: `<p:animRot by="300000">${cBhvr(ids, spid, Math.max(1, Math.round(dur / 6)), ' autoRev="1" repeatCount="3000"')}</p:animRot>`,
      };
    case 'flash':
      return still ? null : {
        presetID: 35, presetClass: 'emph', subtype: 0,
        body: `<p:anim calcmode="lin" valueType="num">${cBhvr(ids, spid, Math.max(1, Math.round(dur / 4)), ' autoRev="1" repeatCount="2000"', 'style.opacity')}`
          + '<p:tavLst><p:tav tm="0"><p:val><p:fltVal val="1"/></p:val></p:tav><p:tav tm="100000"><p:val><p:fltVal val="0.25"/></p:val></p:tav></p:tavLst></p:anim>',
      };
    default:
      return null;
  }
}

const NODE_TYPE: Record<Build['start'], string> = { click: 'clickEffect', with: 'withEffect', after: 'afterEffect' };

/**
 * 一页的 <p:timing>。没有能导出的点击动画时返回空字符串。
 * 结构和 PowerPoint 自己写的一样：主序列里每次点击一个 par，里面每个"上一项之后"开一个 par，
 * "与上一项同时"放进同一个 par；第一次点击之前的项跟着页面开始自动播放。
 */
export function timingXml(slide: Slide, targets: ReadonlyMap<string, Target>, pace: number, level: MotionLevel | undefined): string {
  const builds = (slide.builds ?? []).filter((b) => objectIdOf(b.ref) && targets.has(b.ref));
  if (!builds.length) return '';
  const still = level === 'static';
  // 每一步从 0 算起：所有点击都当作在 0 时刻，排出来就是步内的偏移
  const scheduled = scheduleBuilds(builds, builds.map(() => 0));
  const ids = new Ids();
  ids.next(); // 1：根节点
  ids.next(); // 2：主序列
  const steps: string[] = [];
  let i = 0;
  while (i < scheduled.length) {
    const step = scheduled[i].step;
    const groups: string[] = [];
    const stepId = ids.next();
    while (i < scheduled.length && scheduled[i].step === step) {
      // 一组：一项"单击时 / 上一项之后"加上后面跟着的"与上一项同时"
      const groupId = ids.next();
      const trigger = scheduled[i].begin - (scheduled[i].build.delay ?? 0);
      const effects: string[] = [];
      do {
        const s = scheduled[i];
        const target = targets.get(s.build.ref)!;
        const dur = ms(s.duration, pace);
        const effectId = ids.next();
        const e = s.kind === 'enter' ? enterEffect(ids, s, target.spid, dur, still)
          : s.kind === 'exit' ? exitEffect(ids, s, target.spid, dur, still)
            : emphasisEffect(ids, s, target.spid, dur, still);
        if (e) {
          effects.push(`<p:par><p:cTn id="${effectId}" presetID="${e.presetID}" presetClass="${e.presetClass}" presetSubtype="${e.subtype}" fill="hold" grpId="0" nodeType="${NODE_TYPE[s.build.start]}">`
            + `<p:stCondLst><p:cond delay="${s.build.delay ? ms(s.build.delay, pace) : 0}"/></p:stCondLst><p:childTnLst>${e.body}</p:childTnLst></p:cTn></p:par>`);
        }
        i++;
      } while (i < scheduled.length && scheduled[i].step === step && scheduled[i].build.start === 'with');
      if (effects.length) {
        groups.push(`<p:par><p:cTn id="${groupId}" fill="hold"><p:stCondLst><p:cond delay="${trigger > 0 ? ms(trigger, pace) : 0}"/></p:stCondLst>`
          + `<p:childTnLst>${effects.join('')}</p:childTnLst></p:cTn></p:par>`);
      }
    }
    if (!groups.length) continue;
    // 第 0 步：页面开始时自动播放
    const start = step === 0 ? '<p:cond delay="indefinite"/><p:cond evt="onBegin" delay="0"><p:tn val="2"/></p:cond>' : '<p:cond delay="indefinite"/>';
    steps.push(`<p:par><p:cTn id="${stepId}" fill="hold"><p:stCondLst>${start}</p:stCondLst><p:childTnLst>${groups.join('')}</p:childTnLst></p:cTn></p:par>`);
  }
  if (!steps.length) return '';
  const animated = [...new Set(builds.map((b) => b.ref))].map((r) => targets.get(r)!).filter((t) => t.text);
  const bld = animated.length ? `<p:bldLst>${animated.map((t) => `<p:bldP spid="${t.spid}" grpId="0" animBg="1"/>`).join('')}</p:bldLst>` : '';
  return '<p:timing><p:tnLst><p:par><p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot"><p:childTnLst>'
    + '<p:seq concurrent="1" nextAc="seek"><p:cTn id="2" dur="indefinite" nodeType="mainSeq"><p:childTnLst>'
    + steps.join('')
    + '</p:childTnLst></p:cTn>'
    + '<p:prevCondLst><p:cond evt="onPrev" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:prevCondLst>'
    + '<p:nextCondLst><p:cond evt="onNext" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:nextCondLst>'
    + `</p:seq></p:childTnLst></p:cTn></p:par></p:tnLst>${bld}</p:timing>`;
}
