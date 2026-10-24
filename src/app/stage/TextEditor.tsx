import { useEffect, useLayoutEffect, useRef, type CSSProperties } from 'react';
import type { ShapeObject, Slide, TextObject } from '../../core/model/types';
import { removeObjects, updateObject } from '../../core/commands';
import { fontStack } from '../../core/fonts';
import { resolveFont, resolveTextStyle, shapeTextBox } from '../../core/objects';
import { useEditorStore } from '../state/EditorContext';
import { textEditing } from '../state/textEditing';
import { useSlideLook } from '../state/useSlideLook';
import { framePoint, type Frame } from './frame';

/**
 * 在画面上直接打字：一个和画面里的文字同字体、同字号、同颜色、同角度的输入框，盖在元素的位置上
 * （画面里暂时不画这个元素）。每次输入都写进文档，所以画面、缩略图、图层列表实时更新；
 * 一次编辑只算一步撤销。按 Esc 或点别处结束；空的文本框结束时自动删掉。
 */
export function TextEditor({ slide, object, frame, selectAll }: {
  slide: Slide;
  object: TextObject | ShapeObject;
  /** 元素框在画布上的位置（像素） */
  frame: Frame;
  selectAll: boolean;
}) {
  const store = useEditorStore();
  const { look, color } = useSlideLook(slide);
  const ref = useRef<HTMLTextAreaElement>(null);
  const isText = object.kind === 'text';
  const text = object.text ?? '';
  const s = resolveTextStyle(isText ? object.style : object.textStyle, isText ? 'box' : 'shape');
  const font = resolveFont(s, look);
  /** 每个舞台单位多少像素 */
  const k = frame.w / object.w;

  // 形状里的文字只占形状中间的一块
  const box = isText ? { x: 0, y: 0, w: 1, h: 1 } : shapeTextBox(object.shape);
  const width = box.w * frame.w;
  const center = framePoint(frame, [(box.x + box.w / 2 - 0.5) * frame.w, (box.y + box.h / 2 - 0.5) * frame.h]);

  useEffect(() => {
    const el = ref.current!;
    el.focus({ preventScroll: true });
    if (selectAll) el.select();
    else el.setSelectionRange(el.value.length, el.value.length);
  }, []);

  // 高度跟着内容走（和画面里的文本框一样）
  useLayoutEffect(() => {
    const el = ref.current!;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [text, k, s.size, s.lineHeight, width]);

  const finish = () => {
    store.sealHistory();
    textEditing.stop();
    const current = store.getState().doc.slides.find((x) => x.id === slide.id)?.objects?.find((o) => o.id === object.id);
    if (current?.kind === 'text' && !current.text.trim()) store.dispatch({ ...removeObjects(slide.id, [object.id]), label: '删除空文本框' });
  };

  const style: CSSProperties = {
    left: center[0],
    top: center[1],
    width,
    transform: `translate(-50%, -50%) rotate(${frame.angle}rad)`,
    fontFamily: fontStack(font.def),
    fontWeight: font.weight,
    fontStyle: s.italic ? 'italic' : 'normal',
    textDecoration: s.underline ? 'underline' : 'none',
    fontSize: s.size * k,
    lineHeight: s.lineHeight,
    letterSpacing: `${s.spacing}em`,
    textAlign: s.align,
    color: color(s.color),
    opacity: object.opacity ?? 1,
  };

  return (
    <textarea
      ref={ref}
      className="text-editor"
      style={style}
      value={text}
      rows={1}
      spellCheck={false}
      aria-label="编辑文字"
      onChange={(e) => store.dispatch(updateObject(slide.id, object.id, { text: e.target.value }, '编辑文字', 'text'))}
      onBlur={finish}
      onPointerDown={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          ref.current?.blur();
        }
      }}
    />
  );
}
