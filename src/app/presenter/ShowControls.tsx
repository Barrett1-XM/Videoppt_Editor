import { useEffect, useReducer } from 'react';
import type { Presentation } from '../../core/model/types';
import { useThumbnails } from '../thumbnails/useThumbnails';
import { Icon, type IconName } from '../ui/Icon';
import type { ShowTools } from './showTools';

/** 放映工具状态变了就重新渲染 */
export function useShowTools(tools: ShowTools) {
  const [, bump] = useReducer((n: number) => n + 1, 0);
  useEffect(() => tools.onChange(bump), [tools]);
  return tools;
}

interface ToolDef {
  id: string;
  icon: IconName;
  label: string;
  key: string;
  on: (t: ShowTools) => boolean;
  run: (t: ShowTools) => void;
}

const TOOLS: readonly ToolDef[] = [
  { id: 'laser', icon: 'laser', label: '激光笔', key: 'L', on: (t) => t.tool === 'laser', run: (t) => t.toggleTool('laser') },
  { id: 'pen', icon: 'pen', label: '画笔', key: 'P', on: (t) => t.tool === 'pen', run: (t) => t.toggleTool('pen') },
  { id: 'erase', icon: 'eraser', label: '擦掉画的线', key: 'E', on: () => false, run: (t) => t.clearInk() },
  { id: 'blank', icon: 'screenOff', label: '黑屏', key: 'B', on: (t) => t.blank === 'black', run: (t) => t.toggleBlank('black') },
  { id: 'overview', icon: 'grid', label: '所有页面', key: 'G', on: (t) => t.overview, run: (t) => t.setOverview(!t.overview) },
];

/** 激光笔、画笔、擦除、黑屏、总览一排按钮（全屏放映的浮动工具条和演讲者视图共用） */
export function ShowToolButtons({ tools, className }: { tools: ShowTools; className: string }) {
  useShowTools(tools);
  return (
    <>
      {TOOLS.map((d) => (
        <button key={d.id} type="button" className={className + (d.on(tools) ? ' on' : '')} aria-pressed={d.on(tools)}
          title={`${d.label}（${d.key}）`} aria-label={d.label}
          onClick={(e) => { e.stopPropagation(); d.run(tools); }}>
          <Icon name={d.icon} size={18} />
        </button>
      ))}
    </>
  );
}

/** 正在输入页码时屏幕中间的提示 */
export function JumpBadge({ tools, count }: { tools: ShowTools; count: number }) {
  useShowTools(tools);
  if (!tools.jump) return null;
  const n = Number(tools.jump);
  return (
    <div className="show-jump" role="status">
      <p className="show-jump-line">跳到第 <strong>{tools.jump}</strong> 页</p>
      <span>{n >= 1 && n <= count ? '按回车' : `只有 ${count} 页`}</span>
    </div>
  );
}

/** 页面总览：所有页面的缩略图，点一下跳过去；Esc 或 G 关掉 */
export function ShowOverview({ doc, tools, current, onPick }: { doc: Presentation; tools: ShowTools; current: number; onPick: (index: number) => void }) {
  useShowTools(tools);
  const thumbs = useThumbnails(doc);
  if (!tools.overview) return null;
  return (
    <div className="show-overview" role="dialog" aria-label="所有页面" onClick={(e) => { e.stopPropagation(); tools.setOverview(false); }}>
      <div className="show-overview-grid">
        {doc.slides.map((s, i) => (
          <button key={s.id} type="button" className={'show-overview-item' + (i === current ? ' current' : '')}
            onClick={(e) => { e.stopPropagation(); tools.setOverview(false); onPick(i); }}>
            {thumbs[s.id] ? <img src={thumbs[s.id]} alt="" /> : <span className="show-overview-empty" />}
            <span className="show-overview-num">{i + 1}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
