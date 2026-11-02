import { useState } from 'react';
import type { Slide } from '../../core/model/types';
import { setElementHidden, updateObject } from '../../core/commands';
import { NAME_MAX, expandGroups, objectOfRef, slideItems, type SlideItem } from '../../core/objects';
import { useEditor, useEditorStore } from '../state/EditorContext';
import { Icon, type IconName } from '../ui/Icon';
import { PanelSection } from '../ui/PanelSection';

const KIND_ICONS: Record<string, IconName> = { text: 'text', shape: 'shapes', line: 'line', image: 'image', icon: 'icons' };

const iconOf = (item: SlideItem): IconName => (item.kind === 'object' ? KIND_ICONS[item.object.kind] : 'layers');
const isHidden = (slide: Slide, item: SlideItem) => (item.kind === 'object' ? !!item.object.hidden : !!slide.elements?.[item.ref]?.hidden);

/**
 * 图层：这一页里所有的东西，上层的在前（自由元素在效果元素上面）。点一下选中（Shift 加选），
 * 眼睛显示 / 隐藏，锁定后在画面上不能拖动；双击自由元素的名字可以改名（方便在很多元素里找到它）。
 * 隐藏了的东西在画面上点不到，只能在这里选中。
 */
export function LayerSection({ slide }: { slide: Slide }) {
  const store = useEditorStore();
  const selection = useEditor((s) => s.selection);
  const openGroup = useEditor((s) => s.openGroup);
  const [renaming, setRenaming] = useState<string | null>(null);
  const items = slideItems(slide);

  // 列表里点组合中的一个只选它（进入组合），和在画面上再点一下一样
  const pick = (ref: string, add: boolean) => {
    const group = objectOfRef(slide, ref)?.group ?? null;
    if (!add) return store.setSelection(selection.length === 1 && selection[0] === ref ? [] : [ref], group);
    if (group && group === openGroup) return store.setSelection(selection.includes(ref) ? selection.filter((r) => r !== ref) : [...selection, ref], group);
    const members = expandGroups(slide, [ref]);
    store.setSelection(selection.includes(ref) ? selection.filter((r) => !members.includes(r)) : [...selection, ...members]);
  };

  const toggleHidden = (item: SlideItem) => {
    const hidden = !isHidden(slide, item);
    if (item.kind === 'object') store.dispatch(updateObject(slide.id, item.object.id, { hidden }, hidden ? '隐藏' : '显示'));
    else store.dispatch(setElementHidden(slide.id, item.ref, hidden));
  };

  return (
    <PanelSection title="图层" badge={items.length > 0 ? items.length : undefined}>
      <ul className="element-list layer-list">
        {items.map((item) => {
          const hidden = isHidden(slide, item);
          const o = item.kind === 'object' ? item.object : undefined;
          const on = selection.includes(item.ref);
          return (
            <li key={item.ref} className={(on ? 'on' : '') + (hidden ? ' hidden' : '') + (o?.group ? ' grouped' : '')}>
              {renaming === item.ref && o ? (
                <input className="layer-rename" autoFocus defaultValue={o.name ?? ''} placeholder={item.label} maxLength={NAME_MAX} aria-label="图层名字"
                  onBlur={(e) => { store.dispatch(updateObject(slide.id, o.id, { name: e.target.value.trim() || undefined }, '改名')); setRenaming(null); }}
                  onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') setRenaming(null); }} />
              ) : (
                <button className="element-name" onClick={(e) => pick(item.ref, e.shiftKey)} onDoubleClick={() => o && setRenaming(item.ref)}
                  title={o ? '双击改名' : '效果自带的元素'}>
                  <Icon name={iconOf(item)} size={14} />
                  <span className="layer-label">{item.label}</span>
                  {item.kind === 'element' && slide.elements?.[item.ref] && <span className="dot" title="已调整" />}
                </button>
              )}
              {o && (
                <button className={'icon-btn sm' + (o.locked ? ' active' : ' quiet')} title={o.locked ? '解锁' : '锁定'} aria-label={(o.locked ? '解锁' : '锁定') + item.label}
                  onClick={() => store.dispatch(updateObject(slide.id, o.id, { locked: !o.locked }, o.locked ? '解锁' : '锁定'))}>
                  <Icon name={o.locked ? 'lock' : 'unlock'} size={14} />
                </button>
              )}
              <button className="icon-btn sm" title={hidden ? '显示' : '隐藏'} aria-label={(hidden ? '显示' : '隐藏') + item.label} onClick={() => toggleHidden(item)}>
                <Icon name={hidden ? 'eyeOff' : 'eye'} size={15} />
              </button>
            </li>
          );
        })}
      </ul>
      {!items.length && <p className="hint">这一页还没有可以单独调整的东西。用上面功能区的"文本""形状""图片"添加。</p>}
    </PanelSection>
  );
}
