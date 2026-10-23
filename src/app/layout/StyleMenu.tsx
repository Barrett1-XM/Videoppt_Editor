import { setAccent, setPace } from '../../core/commands';
import { PACE_MAX, PACE_MIN, resolvePace } from '../../core/motion';
import { useEditor, useEditorStore } from '../state/EditorContext';
import { Icon } from '../ui/Icon';
import { Popover } from '../ui/Popover';

/** 推荐的主题色（演示画面里的强调色，和编辑器界面本身的颜色无关） */
const ACCENTS = ['#3d8bff', '#8b5cf6', '#ff5a36', '#18c29c', '#f5b400', '#e6e8ee'];

/** 工具栏的"风格"面板：整份演示的主题色和整体节奏 */
export function StyleMenu() {
  const store = useEditorStore();
  const accent = useEditor((s) => s.doc.theme.accent);
  const pace = useEditor((s) => resolvePace(s.doc.theme.pace));

  return (
    <Popover label="主题色和整体节奏" trigger={<><span className="accent-dot" style={{ background: accent }} />风格<Icon name="chevronDown" size={14} /></>}>
      <div className="popover-body">
        <div className="popover-title">主题色</div>
        <div className="swatches">
          {ACCENTS.map((c) => (
            <button key={c} className={'swatch' + (accent.toLowerCase() === c ? ' on' : '')} style={{ background: c }}
              onClick={() => { store.dispatch(setAccent(c)); store.sealHistory(); }} aria-label={`主题色 ${c}`} />
          ))}
          <label className="swatch custom" title="自定义颜色">
            <input type="color" value={accent} onChange={(e) => store.dispatch(setAccent(e.target.value))} onBlur={store.sealHistory} />
          </label>
        </div>
        <div className="popover-title">整体节奏</div>
        <label className="pace" htmlFor="deck-pace">
          <span>沉稳</span>
          <input id="deck-pace" type="range" min={PACE_MIN} max={PACE_MAX} step={0.05} value={pace}
            onChange={(e) => store.dispatch(setPace(Number(e.target.value)))} onPointerUp={store.sealHistory} />
          <span>动感</span>
        </label>
        <p className="hint">所有动画一起变快或变慢，页面时长不变。</p>
      </div>
    </Popover>
  );
}
