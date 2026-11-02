import type { Slide, SlideObject } from '../../../core/model/types';
import type { ObjectPatch } from '../../../core/commands';
import { updateObject } from '../../../core/commands';
import { deckAspect, pxToUnits, stageFrame, unitsToPx } from '../../../core/layout';
import { useDocument, useEditorStore } from '../../state/EditorContext';
import { stageStatus } from '../../state/stageStatus';
import { NumberInput } from '../../ui/NumberInput';
import { PanelSection } from '../../ui/PanelSection';

/**
 * 位置和大小，按 1080p 成片的像素显示（和 PowerPoint 一样：X、Y 是框左上角离页面左上角的距离，不算旋转）。
 * 页面左上角是整个画面的左上角（画面比例不是 16:9 时，包括多出来的边）。
 * 改宽高时左上角不动。文本框的高度可以拉高（不会比文字矮），表格改高度是按比例改各行的行高；线条只有长度。
 */

/** 元素框的高度：文本框、表格（高度随文字）和线条用画面上实际的高度 */
function heightOf(o: SlideObject): number {
  const rendered = stageStatus.api()?.objectSize(o.id)?.h;
  switch (o.kind) {
    case 'text': return rendered ?? o.h ?? 0;
    case 'line': return rendered ?? 0;
    case 'table': return rendered ?? o.rows.reduce((a, b) => a + b, 0);
    default: return o.h;
  }
}

type FrameSize = { w: number; h: number };

/** 文档里的中心坐标（y 向上）换成左上角的像素坐标（y 向下）；frame 是整个画面的大小 */
function toPx(o: SlideObject, h: number, frame: FrameSize) {
  return {
    x: unitsToPx(o.x - o.w / 2 + frame.w / 2),
    y: unitsToPx(frame.h / 2 - (o.y + h / 2)),
    w: unitsToPx(o.w),
    h: unitsToPx(h),
  };
}

type PxField = 'x' | 'y' | 'w' | 'h';

/** 改某一项像素值后的新位置和大小（左上角不动） */
function fromPx(o: SlideObject, h: number, frame: FrameSize, field: PxField, value: number): ObjectPatch {
  const box = { ...toPx(o, h, frame), [field]: value };
  const w = pxToUnits(box.w), hh = o.kind === 'line' ? h : pxToUnits(box.h);
  const patch: ObjectPatch = { x: pxToUnits(box.x) - frame.w / 2 + w / 2, y: frame.h / 2 - pxToUnits(box.y) - hh / 2, w };
  // 表格的高度是各行加起来的：按比例改每一行的最小行高（字放不下的行不会比字矮）
  if (o.kind === 'table') patch.rows = o.rows.map((r) => r * (hh / Math.max(h, 1e-6)));
  else if (o.kind !== 'line') patch.h = hh;
  return patch;
}

export function GeometrySection({ slide, object }: { slide: Slide; object: SlideObject }) {
  const store = useEditorStore();
  const frame = stageFrame(deckAspect(useDocument()));
  const h = heightOf(object);
  const box = toPx(object, h, frame);
  const set = (field: PxField, v: number) => store.dispatch(updateObject(slide.id, object.id, fromPx(object, h, frame, field, v), '位置和大小', `geometry-${field}`));
  const field = (key: PxField, label: string) => (
    <label className="field compact" htmlFor={`geo-${key}`}>
      <span>{label}</span>
      <NumberInput id={`geo-${key}`} step={1} digits={0} value={box[key]} onChange={(v) => set(key, v)} onCommit={store.sealHistory} />
    </label>
  );

  return (
    <PanelSection title="位置和大小">
      <div className="row">
        {field('x', 'X')}
        {field('y', 'Y')}
      </div>
      <div className="row">
        {field('w', object.kind === 'line' ? '长度' : '宽')}
        {object.kind !== 'line' && field('h', '高')}
        <label className="field compact" htmlFor="geo-r">
          <span>旋转（°）</span>
          <NumberInput id="geo-r" step={1} digits={1} value={object.rotation ?? 0}
            onChange={(rotation) => store.dispatch(updateObject(slide.id, object.id, { rotation }, '旋转', 'geometry-r'))} onCommit={store.sealHistory} />
        </label>
      </div>
    </PanelSection>
  );
}
