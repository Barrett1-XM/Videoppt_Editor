import { describe, expect, it } from 'vitest';
import { SHAPES, shapePath } from '../src/core/objects/shapes';
import { arcToCubics, customGeometry, geometry, parseSvgPath, textInset } from '../src/services/export/pptx/geometry';
import { workbook } from '../src/services/export/pptx/chart';
import { EMU_PER_UNIT, SLIDE_H, SLIDE_W, angle, color, esc, fontSize, frame, pptxPage, rgb } from '../src/services/export/pptx/xml';
import { crc32 } from '../src/services/export/zip';
import { buildTargets, timingXml } from '../src/services/export/pptx/timing';
import { createSlide } from '../src/core/model/factory';
import { createShape, createText } from '../src/core/objects';

/** 按中央目录读出 ZIP 里的文本文件 */
function unzipText(bytes: Uint8Array): Record<string, string> {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const end = bytes.length - 22;
  const count = v.getUint16(end + 10, true);
  let p = v.getUint32(end + 16, true);
  const out: Record<string, string> = {};
  for (let i = 0; i < count; i++) {
    const size = v.getUint32(p + 20, true);
    const nameLen = v.getUint16(p + 28, true);
    const local = v.getUint32(p + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nameLen));
    const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
    const data = bytes.subarray(start, start + size);
    expect(crc32(data)).toBe(v.getUint32(p + 16, true));
    out[name] = new TextDecoder().decode(data);
    p += 46 + nameLen;
  }
  return out;
}

describe('PPTX：单位和颜色', () => {
  it('舞台 11.2 × 6.3 正好是 16:9 宽屏幻灯片', () => {
    expect(Math.round(11.2 * EMU_PER_UNIT)).toBe(SLIDE_W);
    expect(Math.round(6.3 * EMU_PER_UNIT)).toBe(SLIDE_H);
  });

  it('元素框从中心坐标、y 向上换成左上角、y 向下', () => {
    const page = pptxPage(16 / 9);
    expect(page).toEqual({ cx: SLIDE_W, cy: SLIDE_H, left: -5.6, top: 3.15 });
    expect(frame({ x: 0, y: 0, w: 11.2, h: 6.3 }, page)).toEqual({ x: 0, y: 0, cx: SLIDE_W, cy: SLIDE_H });
    const f = frame({ x: -5.6 + 0.5, y: 3.15 - 0.25, w: 1, h: 0.5 }, page); // 贴着左上角
    expect(f.x).toBe(0);
    expect(f.y).toBe(0);
  });

  it('画面比例不是 16:9 时页面变宽或变高，设计区在正中间', () => {
    const wide = pptxPage(32 / 9);
    expect(wide.cx).toBe(SLIDE_W * 2);
    expect(wide.cy).toBe(SLIDE_H);
    // 设计区的左上角在页面宽度的 1/4 处
    expect(frame({ x: -5.6 + 0.5, y: 3.15 - 0.25, w: 1, h: 0.5 }, wide)).toMatchObject({ x: SLIDE_W / 2, y: 0 });
    const tall = pptxPage(4 / 3);
    expect(tall.cx).toBe(SLIDE_W);
    expect(tall.cy).toBe(Math.round(8.4 * EMU_PER_UNIT));
    expect(frame({ x: 0, y: 0, w: 11.2, h: 6.3 }, tall).y).toBe(Math.round(1.05 * EMU_PER_UNIT));
  });

  it('字号、角度换算', () => {
    expect(fontSize(6.3)).toBe(54000); // 整个舞台高 = 540 磅
    expect(fontSize(0)).toBe(100); // 最小 1 磅
    expect(angle(90)).toBe(5400000);
    expect(angle(-90)).toBe(270 * 60000);
  });

  it('颜色：十六进制、rgba、透明度叠乘', () => {
    expect(rgb('#3b82f6')).toEqual({ hex: '3B82F6', alpha: 1 });
    expect(rgb('rgba(255, 0, 0, 0.5)')).toEqual({ hex: 'FF0000', alpha: 0.5 });
    expect(color('#ffffff')).toBe('<a:srgbClr val="FFFFFF"/>');
    expect(color('rgba(0,0,0,0.5)', 0.5)).toBe('<a:srgbClr val="000000"><a:alpha val="25000"/></a:srgbClr>');
  });

  it('转义：特殊字符转义，XML 不允许的控制字符去掉', () => {
    expect(esc('a<b & "c">')).toBe('a&lt;b &amp; &quot;c&quot;&gt;');
    expect(esc('换行\n保留\t' + String.fromCharCode(1) + String.fromCharCode(0xfffe) + '😀')).toBe('换行\n保留\t😀');
  });
});

describe('PPTX：形状几何', () => {
  it('PowerPoint 有的形状用预设，圆角按短边换算', () => {
    expect(geometry('rect', 2, 1)).toContain('prst="rect"');
    expect(geometry('round-rect', 2, 1, 0.25)).toContain('<a:gd name="adj" fmla="val 25000"/>');
    expect(geometry('ellipse', 1, 1)).toContain('prst="ellipse"');
  });

  it('其他形状换成自定义几何，每个形状的路径都能转换', () => {
    for (const s of SHAPES) {
      const xml = geometry(s.id, 2, 1.2);
      expect(xml, s.id).toMatch(/^<a:(prstGeom|custGeom)/);
      expect(() => parseSvgPath(shapePath(s.id, 2, 1.2))).not.toThrow();
    }
    expect(geometry('star', 1, 1)).toContain('<a:custGeom>');
  });

  it('解析路径：H、V 换成直线，Z 回到起点', () => {
    const cmds = parseSvgPath('M 0 0 H 2 V 1 L 0 1 Z');
    expect(cmds).toEqual([
      { op: 'M', p: [0, 0] }, { op: 'L', p: [2, 0] }, { op: 'L', p: [2, 1] }, { op: 'L', p: [0, 1] }, { op: 'Z' },
    ]);
    expect(() => parseSvgPath('m 0 0 l 1 1')).toThrow();
    expect(parseSvgPath('M 1e-3 0 L 2 0')[0]).toEqual({ op: 'M', p: [0.001, 0] });
  });

  it('半圆弧换成两段贝塞尔，端点准确、中点在圆上', () => {
    const segs = arcToCubics([0, 0], [2, 0], 1, 1, 0, false, true);
    expect(segs).toHaveLength(2);
    expect(segs[1][2]).toEqual([2, 0]);
    const mid = segs[0][2];
    expect(Math.hypot(mid[0] - 1, mid[1])).toBeCloseTo(1, 6);
    // 退化：半径为 0 时是直线
    expect(arcToCubics([0, 0], [1, 1], 0, 0, 0, false, true)).toEqual([[[0, 0], [1, 1], [1, 1]]]);
  });

  it('文字边距减去预设形状自带的文字区域，自定义几何不减', () => {
    const k = (1 - Math.SQRT1_2) / 2;
    const [l, t] = textInset('ellipse', 2, 2, [0.3, 0.3, 0.3, 0.3]);
    expect(l).toBeCloseTo(0.3 - 2 * k, 9);
    expect(t).toBeCloseTo(0.3 - 2 * k, 9);
    expect(textInset('diamond', 2, 2, [0.5, 0.5, 0.5, 0.5])).toEqual([0, 0, 0, 0]);
    expect(textInset('rect', 2, 2, [0.1, 0.2, 0.3, 0.4])).toEqual([0.1, 0.2, 0.3, 0.4]);
    expect(textInset('star', 2, 2, [0.5, 0.5, 0.5, 0.5])).toEqual([0.5, 0.5, 0.5, 0.5]);
  });

  it('自定义几何的 fill / stroke 开关', () => {
    const xml = customGeometry([{ d: 'M 0 0 L 1 1', fill: false }, { d: 'M 0 0 L 1 0 L 1 1 Z', stroke: false }], 1, 1);
    expect(xml).toContain('fill="none"');
    expect(xml).toContain('stroke="0"');
  });
});

describe('PPTX：图表的嵌入工作簿', () => {
  it('A 列分类、第一行系列名，空值不写单元格，文字转义', () => {
    const files = unzipText(workbook({
      data: {
        categories: ['2024', 'R&D'],
        series: [{ name: '收入', values: [120, null] }, { name: '<毛利>', values: [40, 55.5] }],
      },
    }));
    expect(Object.keys(files).sort()).toEqual([
      '[Content_Types].xml', '_rels/.rels', 'xl/_rels/workbook.xml.rels', 'xl/styles.xml', 'xl/workbook.xml', 'xl/worksheets/sheet1.xml',
    ]);
    const sheet = files['xl/worksheets/sheet1.xml'];
    expect(sheet).toContain('<c r="B1" t="inlineStr"><is><t>收入</t></is></c>');
    expect(sheet).toContain('<t>&lt;毛利&gt;</t>');
    expect(sheet).toContain('<t>R&amp;D</t>');
    expect(sheet).toContain('<c r="B2"><v>120</v></c>');
    expect(sheet).not.toContain('r="B3"');
    expect(sheet).toContain('<c r="C3"><v>55.5</v></c>');
  });
});

describe('PPTX：点击动画', () => {
  /** 标签是否成对、正确嵌套（node 环境没有 DOMParser） */
  function balanced(xml: string): boolean {
    const stack: string[] = [];
    for (const m of xml.matchAll(/<(\/?)([\w:]+)[^>]*?(\/?)>/g)) {
      if (m[3]) continue;
      if (!m[1]) stack.push(m[2]);
      else if (stack.pop() !== m[2]) return false;
    }
    return stack.length === 0;
  }

  const setup = () => {
    const a = createText('body');
    const b = createShape('rect');
    const g1 = { ...createShape('rect'), group: 'g' };
    const slide = {
      ...createSlide('blank'),
      objects: [a, b, g1],
      builds: [
        { id: '1', ref: `obj:${a.id}`, kind: 'enter' as const, preset: 'rise', start: 'click' as const },
        { id: '2', ref: `obj:${b.id}`, kind: 'enter' as const, preset: 'zoom-in', start: 'with' as const, delay: 0.5 },
        { id: '3', ref: 'title', kind: 'enter' as const, preset: 'fade', start: 'click' as const },
        { id: '4', ref: `obj:${g1.id}`, kind: 'enter' as const, preset: 'fade', start: 'click' as const },
        { id: '5', ref: `obj:${a.id}`, kind: 'emphasis' as const, preset: 'dim', start: 'click' as const },
        { id: '6', ref: `obj:${b.id}`, kind: 'exit' as const, preset: 'slide-left', start: 'after' as const },
      ],
    };
    const ids = new Map([[a.id, 2], [b.id, 3], [g1.id, 4]]);
    return { slide, targets: buildTargets(slide, ids) };
  };

  it('只给不在组合里的自由元素写动画，每次点击一个 par', () => {
    const { slide, targets } = setup();
    expect([...targets.values()].map((t) => t.spid)).toEqual([2, 3]);
    const xml = timingXml(slide, targets, 1, undefined);
    expect(balanced(xml)).toBe(true);
    // 两次点击：出现（a + 同时 b）、强调 a（之后 b 飞出）
    expect(xml.match(/<p:cond delay="indefinite"\/>/g)).toHaveLength(2);
    expect(xml).toContain('nodeType="clickEffect"');
    expect(xml).toContain('nodeType="withEffect"');
    expect(xml).toContain('nodeType="afterEffect"');
    expect(xml).toContain('presetClass="exit" presetSubtype="8"');
    expect(xml).toContain('<p:strVal val="0.3"/>');
    expect(xml).toContain('<p:cond delay="500"/>');
    // 文本框和形状要写 bldP
    expect(xml).toContain('<p:bldP spid="2" grpId="0" animBg="1"/><p:bldP spid="3" grpId="0" animBg="1"/>');
    // 节点 id 不重复
    const nodeIds = [...xml.matchAll(/<p:cTn id="(\d+)"/g)].map((m) => m[1]);
    expect(new Set(nodeIds).size).toBe(nodeIds.length);
  });

  it('静态强度下只出现、消失；整体节奏换算成真实时间；没有能导出的项时不写', () => {
    const { slide, targets } = setup();
    const still = timingXml(slide, targets, 1, 'static');
    expect(still).not.toContain('<p:anim ');
    expect(still).toContain('presetID="1"');
    expect(timingXml(slide, targets, 2, undefined)).toContain('<p:cond delay="250"/>');
    expect(timingXml({ ...slide, builds: slide.builds.filter((b) => b.ref === 'title') }, targets, 1, undefined)).toBe('');
  });
});
