import { useMemo } from 'react';
import type { ColorValue, Slide } from '../../core/model/types';
import { resolveLook, slideTheme, type LookDef } from '../../core/looks';
import { resolveColor } from '../../core/objects';
import { useEditor } from './EditorContext';

export interface SlideLook {
  look: LookDef;
  accent: string;
  /** 颜色在这一页风格下的实际值（CSS），和画面里画出来的一致 */
  color(value: ColorValue): string;
}

/** 某一页实际使用的风格（页面自己选的风格，或者整份的风格），颜色面板、文字编辑框用它显示真实的颜色和字体 */
export function useSlideLook(slide: Pick<Slide, 'look'>): SlideLook {
  const theme = useEditor((s) => s.doc.theme);
  return useMemo(() => {
    const look = resolveLook(slideTheme(theme, slide));
    return { look, accent: theme.accent, color: (v: ColorValue) => resolveColor(v, look, theme.accent) };
  }, [theme, slide.look]);
}
