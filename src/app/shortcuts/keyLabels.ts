import { SHORTCUTS, SHORTCUT_GROUPS, type ShortcutGroup } from './keymap';
import { SHOW_KEY_ROWS } from '../presenter/showTools';

/**
 * 把快捷键表里的写法（"mod+shift+z"）变成给人看的按键（Ctrl Shift Z，或 Mac 上的 ⌘ ⇧ Z），
 * 并整理成"快捷键一览"用的分组列表。
 */

export const isMacPlatform = () => typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

const NAMED: Record<string, string> = {
  arrowup: '↑', arrowdown: '↓', arrowleft: '←', arrowright: '→',
  escape: 'Esc', enter: 'Enter', delete: 'Delete', backspace: 'Backspace',
};
const MODS = {
  pc: { mod: 'Ctrl', shift: 'Shift', alt: 'Alt' },
  mac: { mod: '⌘', shift: '⇧', alt: '⌥' },
} as const;

/** 一种按法（不含"|"）拆成一个个按键 */
export function keyCaps(combo: string, mac = false): string[] {
  const mods = mac ? MODS.mac : MODS.pc;
  return combo.split('+').map((k) => (k in mods ? mods[k as keyof typeof mods] : NAMED[k] ?? k.toUpperCase()));
}

/** 快捷键一览里的一行：一个功能和它的按法 */
export interface ShortcutRow {
  label: string;
  /** 每种按法一组按键；方向键四个方向合成一组"方向键" */
  combos: string[][];
}

/** 系统剪贴板处理的快捷键（见 useClipboard），不在快捷键表里，一览里也列出来 */
const CLIPBOARD_ROWS: { label: string; keys: string }[] = [
  { label: '复制', keys: 'mod+c' },
  { label: '剪切', keys: 'mod+x' },
  { label: '粘贴', keys: 'mod+v' },
];

const ARROWS = ['arrowup', 'arrowdown', 'arrowleft', 'arrowright'];

/**
 * 按分组整理快捷键：同一个功能只列一行；每条只取第一种写法（第二种往往是同一个键按住 Shift 时的字符，或者备用键）；
 * 同一功能的四个方向键合成"方向键"。
 */
export function shortcutSheet(mac = false): { group: ShortcutGroup; rows: ShortcutRow[] }[] {
  return SHORTCUT_GROUPS.map((group) => {
    const byLabel = new Map<string, string[]>();
    const entries = [
      ...(group === '常用' ? CLIPBOARD_ROWS : []),
      ...SHORTCUTS.filter((s) => s.group === group),
      ...(group === '放映' ? SHOW_KEY_ROWS : []),
    ];
    for (const s of entries) {
      const first = s.keys.split('|')[0];
      const list = byLabel.get(s.label) ?? [];
      if (!list.includes(first)) list.push(first);
      byLabel.set(s.label, list);
    }
    const rows = [...byLabel].map(([label, combos]): ShortcutRow => {
      const mods = combos.map((c) => c.split('+').slice(0, -1).join('+'));
      const allArrows = combos.length === 4 && combos.every((c) => ARROWS.includes(c.split('+').pop()!)) && new Set(mods).size === 1;
      if (allArrows) {
        const prefix = mods[0] ? keyCaps(mods[0], mac) : [];
        return { label, combos: [[...prefix, '方向键']] };
      }
      return { label, combos: combos.map((c) => keyCaps(c, mac)) };
    });
    return { group, rows };
  });
}
