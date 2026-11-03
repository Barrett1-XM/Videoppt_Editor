import type { ColorValue } from '../../../core/model/types';
import type { LookDef } from '../../../core/looks/catalog';
import type { LookStyle } from '../../../engine/look';
import { REL, type PptxPage } from './xml';
import type { TextContext } from './text';

/**
 * 写一页幻灯片时需要的东西：这一页的风格（颜色、字体、量字）、图片和图表放到哪、关系 id、形状 id。
 */

/** 整个文件共用的素材：同一张图片只存一份 */
export class MediaStore {
  readonly files: { path: string; data: Uint8Array }[] = [];
  private readonly byKey = new Map<string, string>();

  /** 存一个文件，返回它在包里的路径（ppt/media/imageN.ext）。key 相同的只存一次 */
  add(data: Uint8Array, ext: string, key?: string): string {
    const hit = key && this.byKey.get(key);
    if (hit) return hit;
    const path = `ppt/media/image${this.files.length + 1}.${ext}`;
    this.files.push({ path, data });
    if (key) this.byKey.set(key, path);
    return path;
  }
}

/** 一个部件（幻灯片、备注页、图表）的关系表 */
export class Rels {
  readonly list: { id: string; type: string; target: string }[] = [];

  /** 加一条关系，返回 rId；同一个目标只加一次 */
  add(type: string, target: string): string {
    const hit = this.list.find((r) => r.type === type && r.target === target);
    if (hit) return hit.id;
    const id = `rId${this.list.length + 1}`;
    this.list.push({ id, type, target });
    return id;
  }

  /** 包里的绝对路径 → 相对 ppt/slides/ 的路径（幻灯片、备注页、图表都在 ppt/ 下一层） */
  image(path: string) {
    return this.add(REL.image, `../${path.replace(/^ppt\//, '')}`);
  }
}

/** 图表的部件（ppt/charts/chartN.xml 和它嵌的工作簿） */
export interface ChartPart {
  path: string;
  xml: string;
  workbook: Uint8Array;
}

export interface SlideContext extends TextContext {
  accent: string;
  style: LookStyle;
  media: MediaStore;
  rels: Rels;
  charts: ChartPart[];
  /** 页面大小和坐标原点 */
  page: PptxPage;
  /** 这一页里下一个形状 id（1 是整页的形状树） */
  nextId(): number;
  /** 自由元素 id → 它在这一页里的形状 id（写点击动画时按它指向形状） */
  shapeIds: Map<string, number>;
}

export function slideContext(o: {
  look: LookDef; accent: string; style: LookStyle; media: MediaStore; rels: Rels; charts: ChartPart[]; page: PptxPage;
}): SlideContext {
  let id = 1;
  return {
    ...o,
    resolve: (c: ColorValue) => o.style.color(c),
    nextId: () => ++id,
    shapeIds: new Map(),
  };
}
