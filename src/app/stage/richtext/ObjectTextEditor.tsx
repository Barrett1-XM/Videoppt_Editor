import type { RichText, ShapeObject, Slide, TextObject } from '../../../core/model/types';
import { removeObjects, updateObject } from '../../../core/commands';
import { resolveTextStyle, shapeTextBox } from '../../../core/objects';
import { isBlank } from '../../../core/richtext';
import { findSlide } from '../../../core/model/queries';
import { useEditorStore } from '../../state/EditorContext';
import { textEditing } from '../../state/textEditing';
import { useSlideLook } from '../../state/useSlideLook';
import { framePoint, type Frame } from '../frame';
import { RichTextEditor } from './RichTextEditor';

/**
 * 文本框、形状里的字：在画面上直接编辑（画面里暂时不画这个元素，编辑框盖在它的位置上）。
 * 每次修改都写进文档，所以画面、缩略图、图层列表实时更新；连续打字合并成一步撤销。
 * 按 Esc 或点别处结束；空的文本框结束时自动删掉。
 */
export function ObjectTextEditor({ slide, object, frame, selectAll }: {
  slide: Slide;
  object: TextObject | ShapeObject;
  /** 元素框在画布上的位置（像素） */
  frame: Frame;
  selectAll: boolean;
}) {
  const store = useEditorStore();
  const { look, color } = useSlideLook(slide);
  const isText = object.kind === 'text';
  const base = resolveTextStyle(isText ? object.style : object.textStyle, isText ? 'box' : 'shape');
  /** 每个舞台单位多少像素 */
  const k = frame.w / object.w;
  // 形状里的文字只占形状中间的一块
  const box = isText ? { x: 0, y: 0, w: 1, h: 1 } : shapeTextBox(object.shape);
  const center = framePoint(frame, [(box.x + box.w / 2 - 0.5) * frame.w, (box.y + box.h / 2 - 0.5) * frame.h]);

  const finish = () => {
    store.sealHistory();
    textEditing.stop();
    const current = findSlide(store.getState().doc, slide.id)?.objects?.find((o) => o.id === object.id);
    if (current?.kind === 'text' && isBlank(current.text)) store.dispatch({ ...removeObjects(slide.id, [object.id]), label: '删除空文本框' });
  };

  const onChange = (text: RichText, label: string, mergeKey?: string) =>
    store.dispatch(updateObject(slide.id, object.id, { text }, label, mergeKey));

  return (
    <RichTextEditor
      objectId={object.id}
      value={object.text ?? [{ runs: [] }]}
      base={base}
      look={look}
      color={color}
      center={center}
      width={box.w * frame.w}
      height={box.h * frame.h}
      angle={frame.angle}
      k={k}
      opacity={object.opacity ?? 1}
      selectAll={selectAll}
      onChange={onChange}
      onFinish={finish}
      onUndo={() => { store.sealHistory(); store.undo(); }}
      onRedo={() => { store.sealHistory(); store.redo(); }}
    />
  );
}
