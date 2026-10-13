import { describe, expect, it } from 'vitest';
import { fadeAt, frameCount } from '../src/engine/timeline';
import { locateTime } from '../src/core/model/queries';
import { samplePresentation } from '../src/core/io/samples';
import { formatNumber } from '../src/effects/number/format';

describe('时间与格式', () => {
  it('淡入淡出', () => {
    expect(fadeAt(0, 6)).toBe(0);
    expect(fadeAt(3, 6)).toBe(1);
    expect(fadeAt(6, 6)).toBe(0);
    expect(fadeAt(100, Infinity, false)).toBe(1);
  });
  it('帧数与全局时间定位', () => {
    expect(frameCount(6, 30)).toBe(180);
    const doc = samplePresentation(); // 6+7+6+7+7+6
    expect(locateTime(doc, 0)).toEqual({ index: 0, local: 0 });
    expect(locateTime(doc, 6.5)).toEqual({ index: 1, local: 0.5 });
    expect(locateTime(doc, 1000)).toBeNull();
  });
  it('数字格式化', () => {
    expect(formatNumber(1234567, 0)).toBe('1,234,567');
    expect(formatNumber(2.5, 1)).toBe('2.5');
  });
});
