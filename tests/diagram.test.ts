import { describe, expect, it } from 'vitest';
import type { DiagramObject } from '../src/core/model/types';
import { patchObject } from '../src/core/commands';
import {
  DIAGRAM_ITEMS_MAX, DIAGRAM_LAYOUTS, DIAGRAM_LEVEL_MAX, DIAGRAM_TEXT_SIZE, createDiagram, diagramFills, diagramStepProgress, layoutDiagram,
  normalizeDiagramItems, normalizeObject, objectLabel, scaleObject, shownItems, switchDiagramLayout,
} from '../src/core/objects';

const inside = (o: DiagramObject) => {
  const eps = 1e-6;
  const g = layoutDiagram(o);
  return g.nodes.every((n) => n.box.x >= -eps && n.box.y >= -eps && n.box.x + n.box.w <= o.w + eps && n.box.y + n.box.h <= o.h + eps);
};

describe('智能图示：几何', () => {
  it('每种版式的示例都画在框里，每一项一个图形', () => {
    for (const l of DIAGRAM_LAYOUTS) {
      const o = createDiagram(l.id);
      const g = layoutDiagram(o);
      expect(g.nodes.map((n) => n.index)).toEqual(shownItems(o).map((_, i) => i));
      expect(inside(o), l.id).toBe(true);
      // 文字区在图形的外接框里（韦恩图的字可以在交叠区外侧，但仍在框里）
      for (const n of g.nodes) expect(n.text.w).toBeGreaterThan(0);
    }
  });

  it('流程：相邻两项之间一个箭头，从左到右依次出现', () => {
    const g = layoutDiagram(createDiagram('process'));
    expect(g.links).toHaveLength(3);
    expect(g.links.every((l) => l.kind === 'line' && l.arrow)).toBe(true);
    expect(g.nodes.map((n) => n.step)).toEqual([0, 1, 2, 3]);
    expect(g.steps).toBe(4);
  });

  it('层级：按缩进建树，上级在下级的正中间上方，连线是折线', () => {
    const o = createDiagram('hierarchy');
    const g = layoutDiagram(o);
    const cx = (i: number) => g.nodes[i].box.x + g.nodes[i].box.w / 2;
    // 技术（1）下面是硬件（2）和软件（3）
    expect(cx(1)).toBeCloseTo((cx(2) + cx(3)) / 2, 6);
    expect(g.nodes[2].box.y).toBeGreaterThan(g.nodes[1].box.y);
    expect(g.links).toHaveLength(o.items.length - 1);
    expect(g.nodes.map((n) => n.step)).toEqual([0, 1, 2, 2, 1, 1]);
  });

  it('循环：首尾相连，弧线数等于项数', () => {
    const g = layoutDiagram(createDiagram('cycle'));
    expect(g.links).toHaveLength(4);
    expect(g.links.every((l) => l.kind === 'arc')).toBe(true);
  });

  it('金字塔自下而上出现，漏斗自上而下', () => {
    expect(layoutDiagram(createDiagram('pyramid')).nodes.map((n) => n.step)).toEqual([3, 2, 1, 0]);
    expect(layoutDiagram(createDiagram('funnel')).nodes.map((n) => n.step)).toEqual([0, 1, 2, 3]);
  });

  it('条目多于版式上限时只画前几项', () => {
    const o = { ...createDiagram('venn'), items: [{ text: 'a' }, { text: 'b' }, { text: 'c' }, { text: 'd' }] };
    expect(layoutDiagram(o).nodes).toHaveLength(3);
  });

  it('逐项出现的进度只取决于时间', () => {
    expect(diagramStepProgress(0, 0.3, 0)).toBe(0);
    expect(diagramStepProgress(10, 0.3, 5)).toBe(1);
    expect(diagramStepProgress(0.55, 0.3, 0)).toBeCloseTo(0.5, 6);
  });
});

describe('智能图示：数据规则', () => {
  it('条目：至少一条、不超过上限；层级不能跳级、不超过最深', () => {
    expect(normalizeDiagramItems([])).toBeUndefined();
    expect(normalizeDiagramItems(Array.from({ length: 40 }, () => ({ text: 'x' })))).toHaveLength(DIAGRAM_ITEMS_MAX);
    const items = normalizeDiagramItems([{ text: 'a', level: 2 }, { text: 'b', level: 3 }, { text: 'c', level: 9 }, { text: 'd', level: -1 }])!;
    expect(items.map((i) => i.level ?? 0)).toEqual([0, 1, 2, 0]);
    expect(normalizeDiagramItems([{ text: 'a' }, { text: 'b', level: 99 }])![1].level).toBe(1);
    expect(DIAGRAM_LEVEL_MAX).toBeGreaterThanOrEqual(2);
  });

  it('版式不认识、没有条目时整个丢掉；缺省值不存', () => {
    expect(normalizeObject({ ...createDiagram(), layout: 'spiral' })).toBeUndefined();
    expect(normalizeObject({ ...createDiagram(), items: [] })).toBeUndefined();
    const o = normalizeObject({ ...createDiagram(), colors: 'rainbow', textSize: DIAGRAM_TEXT_SIZE }) as DiagramObject;
    expect(o).not.toHaveProperty('colors');
    expect(o).not.toHaveProperty('textSize');
  });

  it('换版式：条目保留，不够时用新版式的示例补齐，框按新比例调整', () => {
    const o = { ...createDiagram('venn'), items: [{ text: '甲' }, { text: '乙' }] };
    const next = switchDiagramLayout(o, 'matrix');
    expect(next.items.map((i) => i.text).slice(0, 2)).toEqual(['甲', '乙']);
    expect(next.items).toHaveLength(4);
    expect(next.w / next.h).toBeCloseTo(6.4 / 4, 2);
    const p = patchObject(o, next) as DiagramObject;
    expect(p.layout).toBe('matrix');
  });

  it('整体缩放时字号一起缩放；图层名用版式和第一项', () => {
    const o = createDiagram('process');
    expect((scaleObject(o, 2, [0, 0]) as DiagramObject).textSize).toBeCloseTo(DIAGRAM_TEXT_SIZE * 2, 6);
    expect(objectLabel(o)).toBe('流程图示：需求调研');
  });

  it('配色：主题色深浅从主题色起逐项变淡；多彩第一项是主题色', () => {
    const o = createDiagram('process');
    const fills = diagramFills(o, '#3d8bff');
    expect(fills[0]).toBe('#3d8bff');
    expect(new Set(fills).size).toBe(4);
    expect(diagramFills({ ...o, colors: 'multi' }, '#3d8bff')[0]).toBe('#3d8bff');
  });
});
