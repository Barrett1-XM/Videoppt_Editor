import type { Command } from './types';
import type { MusicSpec, Presentation } from '../model/types';
import { normalizePace } from '../motion/motion';
import { normalizeMusic } from '../music/catalog';
import { normalizeFontId, normalizeLookId } from '../looks/catalog';
import { TemplateCatalog } from '../templates/catalog';
import { applyTemplate } from '../templates/apply';

export function setTitle(title: string): Command {
  return { label: '修改标题', mergeKey: 'title', run: (doc) => (doc.title === title ? doc : { ...doc, title }) };
}

export function setAccent(accent: string): Command {
  return {
    label: '修改主题色',
    mergeKey: 'accent',
    run: (doc) => (doc.theme.accent === accent ? doc : { ...doc, theme: { ...doc.theme, accent } }),
  };
}

/** 整体节奏（所有动画的速度倍数），拖动滑块时连续修改合并为一步撤销 */
export function setPace(pace: number): Command {
  return {
    label: '修改节奏',
    mergeKey: 'pace',
    run: (doc) => {
      const next = normalizePace(pace);
      if (next === doc.theme.pace) return doc;
      const { pace: _old, ...theme } = doc.theme;
      return { ...doc, theme: next === undefined ? theme : { ...theme, pace: next } };
    },
  };
}

/** 画面风格（背景、字体、卡片、光效）。自己选过的标题字体保留 */
export function setLook(look: string): Command {
  return {
    label: '修改画面风格',
    run: (doc) => {
      const next = normalizeLookId(look);
      return !next || next === doc.theme.look ? doc : { ...doc, theme: { ...doc.theme, look: next } };
    },
  };
}

/** 标题字体（undefined = 跟随画面风格） */
export function setFont(font: string | undefined): Command {
  return {
    label: '修改字体',
    run: (doc) => {
      const next = normalizeFontId(font);
      if (next === doc.theme.font) return doc;
      const { font: _old, ...theme } = doc.theme;
      return { ...doc, theme: next ? { ...theme, font: next } : theme };
    },
  };
}

/** 背景音乐（undefined = 不要音乐）。拖动音量时连续修改合并为一步撤销 */
export function setMusic(music: MusicSpec | undefined): Command {
  return {
    label: '修改背景音乐',
    mergeKey: 'music',
    run: (doc) => {
      const next = music && normalizeMusic(music);
      if (JSON.stringify(next) === JSON.stringify(doc.music)) return doc;
      const { music: _old, ...rest } = doc;
      return next ? { ...rest, music: next } : rest;
    },
  };
}

/** 换模板（保留内容和页面上自己改过的设置），见 templates/apply.ts */
export function switchTemplate(templateId: string): Command {
  return {
    label: '更换模板',
    run: (doc) => {
      const t = TemplateCatalog.get(templateId);
      return !t || doc.templateId === templateId ? doc : applyTemplate(doc, t);
    },
  };
}

/** 整份替换（打开文件、从大纲生成）。也进历史，可以撤销回去。 */
export function replaceDocument(next: Presentation, label = '替换文档'): Command {
  return { label, run: () => next, select: (after) => after.slides[0]?.id ?? null };
}
