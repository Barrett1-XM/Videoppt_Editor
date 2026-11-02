import { useEffect } from 'react';
import { setAccent, setAspect, setFont, setLook, setMotionLevel, setPace } from '../../core/commands';
import { ASPECTS, aspectInfo } from '../../core/layout/aspect';
import { MOTION_LEVELS, PACE_MAX, PACE_MIN, resolveMotionLevel, resolvePace } from '../../core/motion';
import { DEFAULT_LOOK, LOOKS, resolveLook, type LookDef } from '../../core/looks';
import { FONTS, fontStack } from '../../core/fonts';
import { ensureFonts } from '../../engine/fonts';
import { useEditor, useEditorStore } from '../state/EditorContext';
import { Popover } from '../ui/Popover';
import { ToolFace } from '../ui/ToolButton';

/** 推荐的主题色（演示画面里的强调色，和编辑器界面本身的颜色无关） */
const ACCENTS = ['#3d8bff', '#8b5cf6', '#ff5a36', '#18c29c', '#f5b400', '#e6e8ee', '#d4232b', '#111111'];

/** 风格缩略样：背景渐变 + 标题字体写的"字"+ 主题色小圆点 */
function LookTile({ look, accent, on, onPick }: { look: LookDef; accent: string; on: boolean; onPick: () => void }) {
  const heading = FONTS.find((f) => f.id === look.fonts.heading)!;
  return (
    <button type="button" role="radio" aria-checked={on} className={'look-tile' + (on ? ' on' : '')} onClick={onPick} title={look.description}>
      <span className="look-sample" style={{ background: `linear-gradient(${look.background.top}, ${look.background.bottom})` }}>
        <span style={{ fontFamily: fontStack(heading), color: look.text.heading[0], fontWeight: look.fonts.headingWeight }}>演示</span>
        <i style={{ background: accent }} />
      </span>
      <span className="look-label">{look.label}</span>
    </button>
  );
}

/** 功能区的"风格"面板：整份演示的画面风格、标题字体、主题色、画面比例、动效强度和整体节奏 */
export function StyleMenu() {
  const store = useEditorStore();
  const theme = useEditor((s) => s.doc.theme);
  const pace = resolvePace(theme.pace);
  const look = resolveLook(theme);
  const lookId = theme.look ?? DEFAULT_LOOK;
  const level = resolveMotionLevel(theme.motion);
  const aspect = aspectInfo(useEditor((s) => s.doc.aspect));

  // 面板里的风格样张和字体名用各自的字体显示，只下载这几个字
  useEffect(() => {
    const sample = '演示' + FONTS.map((f) => f.label).join('');
    void ensureFonts(FONTS.map((def) => ({ def, weight: def.weights.includes(700) ? 700 : def.weights[0] })), sample);
  }, []);

  return (
    <Popover label="画面风格、字体、主题色、画面比例、动效强度和整体节奏" triggerClass="tool" align="start"
      trigger={<ToolFace icon="palette" label="风格" menu mark={<span className="tool-mark accent" style={{ background: theme.accent }} />} />}>
      <div className="popover-body wide">
        <div className="popover-title">画面风格</div>
        <div className="look-grid" role="radiogroup" aria-label="画面风格">
          {LOOKS.map((l) => (
            <LookTile key={l.id} look={l} accent={theme.accent} on={l.id === lookId} onPick={() => store.dispatch(setLook(l.id))} />
          ))}
        </div>
        <div className="popover-title">标题字体</div>
        <div className="chip-grid three" role="radiogroup" aria-label="标题字体">
          <button type="button" role="radio" aria-checked={!theme.font} className={'chip' + (!theme.font ? ' on' : '')}
            onClick={() => store.dispatch(setFont(undefined))}>
            跟随风格
          </button>
          {FONTS.map((f) => (
            <button key={f.id} type="button" role="radio" aria-checked={theme.font === f.id} className={'chip' + (theme.font === f.id ? ' on' : '')}
              style={{ fontFamily: fontStack(f) }} onClick={() => store.dispatch(setFont(f.id))}>
              {f.label}
            </button>
          ))}
        </div>
        {!theme.font && <p className="hint">现在用的是"{look.label}"自带的{FONTS.find((f) => f.id === look.fonts.heading)?.label}。</p>}
        <div className="popover-title">主题色</div>
        <div className="swatches">
          {ACCENTS.map((c) => (
            <button key={c} className={'swatch' + (theme.accent.toLowerCase() === c ? ' on' : '')} style={{ background: c }}
              onClick={() => { store.dispatch(setAccent(c)); store.sealHistory(); }} aria-label={`主题色 ${c}`} />
          ))}
          <label className="swatch custom" title="自定义颜色">
            <input type="color" value={theme.accent} onChange={(e) => store.dispatch(setAccent(e.target.value))} onBlur={store.sealHistory} />
          </label>
        </div>
        <div className="popover-title">画面比例</div>
        <div className="chip-grid five" role="radiogroup" aria-label="画面比例">
          {ASPECTS.map((a) => (
            <button key={a.id} type="button" role="radio" aria-checked={aspect.id === a.id} className={'chip' + (aspect.id === a.id ? ' on' : '')}
              title={`${a.label}：${a.note}`} onClick={() => store.dispatch(setAspect(a.id))}>
              {a.id}
            </button>
          ))}
        </div>
        <p className="hint">{aspect.label}：{aspect.note}。页面内容都在中间，换比例不会切掉或挤乱任何东西。</p>
        <div className="popover-title">动效强度</div>
        <div className="chip-grid" role="radiogroup" aria-label="动效强度">
          {MOTION_LEVELS.map((l) => (
            <button key={l.id} type="button" role="radio" aria-checked={level === l.id} className={'chip' + (level === l.id ? ' on' : '')}
              title={l.description} onClick={() => store.dispatch(setMotionLevel(l.id))}>
              {l.label}
            </button>
          ))}
        </div>
        <p className="hint">{MOTION_LEVELS.find((l) => l.id === level)!.description}</p>
        <div className="popover-title">整体节奏</div>
        <label className="pace" htmlFor="deck-pace">
          <span>沉稳</span>
          <input id="deck-pace" type="range" min={PACE_MIN} max={PACE_MAX} step={0.05} value={pace}
            disabled={level === 'static'} onChange={(e) => store.dispatch(setPace(Number(e.target.value)))} onPointerUp={store.sealHistory} />
          <span>动感</span>
        </label>
        <p className="hint">{level === 'static' ? '静态时没有动画，节奏不起作用。' : '所有动画一起变快或变慢，页面时长不变。'}</p>
      </div>
    </Popover>
  );
}
