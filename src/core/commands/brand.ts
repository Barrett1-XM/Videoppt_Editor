import type { Command } from './types';
import type { BrandKit, SlideMaster } from '../model/types';
import { applyBrand, normalizeBrand, type BrandApplyOptions } from '../brand/brand';
import { masterSlide, moveToMaster, withMaster } from '../master/master';
import { normalizeMaster } from '../model/validate';
import { LOOK_FOR_TONE, resolveLook, type LookTone } from '../looks/catalog';
import { createId } from '../model/ids';
import { dissolveLoneGroups } from '../objects/normalize';
import { mapSlide, mapSlides, withObjects } from './helpers';

/** 记下（或去掉）品牌套件，不改别的。连续修改（拖颜色）合并成一步撤销 */
export function setBrand(brand: BrandKit | undefined): Command {
  return {
    label: '修改品牌套件',
    mergeKey: 'brand',
    run: (doc) => {
      const kit = brand && normalizeBrand(brand);
      if (JSON.stringify(kit) === JSON.stringify(doc.brand)) return doc;
      const next = { ...doc };
      if (kit) next.brand = kit;
      else delete next.brand;
      return next;
    },
  };
}

/** 应用品牌：记下套件，主色 → 主题色，字体 → 标题字体，Logo → 页脚 Logo（见 core/brand） */
export function applyBrandKit(brand: BrandKit, o?: BrandApplyOptions): Command {
  return { label: '应用品牌', run: (doc) => applyBrand(doc, brand, o) };
}

/** 换掉整个母版（导入 PowerPoint 母版、清空母版） */
export function setMaster(master: SlideMaster | undefined, label = '修改母版'): Command {
  return { label, run: (doc) => withMaster(doc, master && normalizeMaster(master)) };
}

/** 这几页用不用母版 */
export function setSlidesMasterHidden(ids: readonly string[], hidden: boolean): Command {
  return {
    label: hidden ? '这页不用母版' : '这页使用母版',
    run: (doc) => mapSlides(doc, ids, (s) => {
      if (!!s.hideMaster === hidden) return s;
      const { hideMaster: _old, ...rest } = s;
      return hidden ? { ...rest, hideMaster: true } : rest;
    }),
  };
}

/**
 * 把页面上选中的元素放到母版：每一页的同一个位置都有它（比如 Logo、角标、装饰条）。
 * 页面上的那份拿走，入场动画去掉；做完选择清空（元素已经不在这一页上了）。
 */
export function moveObjectsToMaster(slideId: string, ids: readonly string[]): Command {
  const want = new Set(ids);
  return {
    label: '放到母版',
    run: (doc) => {
      const page = doc.slides.find((s) => s.id === slideId);
      if (!page?.objects?.some((o) => want.has(o.id))) return doc;
      const [left, master] = moveToMaster(page.objects, masterSlide(doc).objects ?? [], want, createId);
      const withPage = mapSlide(doc, slideId, (s) => withObjects(s, dissolveLoneGroups(left)));
      return mapSlide(withPage, masterSlide(withPage).id, (m) => withObjects(m, master));
    },
    selectItems: () => [],
  };
}

/**
 * 导入 PowerPoint 母版：品牌（应用）、母版（替换）、画面风格（母版背景深浅和现在的风格不同时跟着换）一步完成，一步撤销。
 */
export function importBrandAndMaster(brand: BrandKit | undefined, master: SlideMaster | undefined, tone?: LookTone): Command {
  return {
    label: '导入 PowerPoint 母版',
    run: (doc) => {
      // 母版装饰里已经有 Logo 了，就不再放到页脚角上（免得一页上出现两个）
      let next = brand ? applyBrand(doc, brand, { logo: !master?.objects?.length }) : doc;
      if (master) next = withMaster(next, normalizeMaster(master));
      if (tone && resolveLook(next.theme).tone !== tone) next = { ...next, theme: { ...next.theme, look: LOOK_FOR_TONE[tone] } };
      return next;
    },
  };
}
