import { useSyncExternalStore } from 'react';

/**
 * 取色器：从屏幕上吸一个颜色。
 *
 * 浏览器支持 EyeDropper（Chrome、Edge）时用系统的取色器，整个屏幕哪里都能吸；
 * 不支持时（Safari、Firefox）退回到画布取色：画布上出现十字光标和放大的色块，点一下吸画面上的颜色，Esc 取消。
 * 两种方式都返回 #rrggbb，取消时返回 null。界面状态，不进文档。
 */

interface NativeEyeDropper {
  open(): Promise<{ sRGBHex: string }>;
}
type EyeDropperCtor = new () => NativeEyeDropper;

let pending: ((hex: string | null) => void) | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

/** 当前在等画布取色（退回方式） */
export const canvasEyedropper = {
  active: () => pending !== null,
  /** 画布上点到了颜色，或者取消（null） */
  finish(hex: string | null) {
    const done = pending;
    pending = null;
    emit();
    done?.(hex);
  },
  subscribe(fn: () => void) {
    listeners.add(fn);
    return () => { listeners.delete(fn); };
  },
};

export function useCanvasEyedropper(): boolean {
  return useSyncExternalStore(canvasEyedropper.subscribe, canvasEyedropper.active);
}

const nativeEyeDropper = (): EyeDropperCtor | undefined =>
  (globalThis as { EyeDropper?: EyeDropperCtor }).EyeDropper;

/** 吸一个颜色 */
export async function pickColorFromScreen(): Promise<string | null> {
  const Native = nativeEyeDropper();
  if (Native) {
    try {
      const { sRGBHex } = await new Native().open();
      return toHex(sRGBHex);
    } catch {
      return null; // 用户按了 Esc
    }
  }
  canvasEyedropper.finish(null); // 上一次还没吸完：先取消
  return new Promise((resolve) => {
    pending = resolve;
    emit();
  });
}

/** EyeDropper 有的浏览器返回 rgb(...)，统一成 #rrggbb */
export function toHex(css: string): string | null {
  const s = css.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(s)) return s;
  const m = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/.exec(s);
  if (!m) return null;
  return '#' + m.slice(1, 4).map((c) => Math.min(255, Number(c)).toString(16).padStart(2, '0')).join('');
}
