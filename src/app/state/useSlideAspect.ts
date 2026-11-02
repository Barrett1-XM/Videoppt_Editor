import { useEffect } from 'react';
import type { AspectId } from '../../core/model/types';
import { aspectInfo, cssAspect } from '../../core/layout/aspect';

/**
 * 把演示的画面比例写成页面上的 CSS 变量，缩略图、画布、放映窗口按它排版：
 * --slide-aspect（如 "4 / 3"，给 aspect-ratio 用）、--slide-ratio（宽 / 高，用来算宽度）。
 */
export function useSlideAspect(aspect: AspectId | undefined) {
  useEffect(() => {
    const root = document.documentElement.style;
    root.setProperty('--slide-aspect', cssAspect(aspect));
    root.setProperty('--slide-ratio', String(Math.round(aspectInfo(aspect).ratio * 10000) / 10000));
  }, [aspect]);
}
