import { useState } from 'react';
import type { Presentation } from '../../core/model/types';
import { Presenter } from '../presenter/Presenter';
import { PresenterConsole } from '../presenter/PresenterConsole';
import { Icon } from '../ui/Icon';
import { useSlideAspect } from '../state/useSlideAspect';

/**
 * 离线放映文件的界面：一张开始页（标题、页数、开始放映 / 演讲者视图），放映结束或按 Esc 回到这里。
 * 一定要先点一下再放映：浏览器要求全屏和播放声音都由用户的点击触发。
 */
export function ShowApp({ doc }: { doc: Presentation }) {
  useSlideAspect(doc.aspect);
  const [mode, setMode] = useState<'idle' | 'show' | 'console'>('idle');
  const notes = doc.slides.filter((sl) => sl.notes?.trim()).length;
  const exit = () => setMode('idle');

  if (mode === 'show') return <Presenter doc={doc} start={0} onExit={exit} />;
  if (mode === 'console') return <PresenterConsole doc={doc} start={0} onExit={exit} />;
  return (
    <main className="show-start">
      <div className="show-card">
        <p className="show-kicker">离线放映</p>
        <h1>{doc.title || '演示'}</h1>
        <p className="show-meta">共 {doc.slides.length} 页{notes ? ` · ${notes} 页有备注` : ''}</p>
        <div className="show-actions">
          <button type="button" className="btn primary" onClick={() => setMode('show')} autoFocus>
            <Icon name="play" />开始放映
          </button>
          <button type="button" className="btn" onClick={() => setMode('console')}>
            <Icon name="eye" />演讲者视图
          </button>
        </div>
        <p className="show-hint">
          放映时点击或按 → 下一步，← 返回，Esc 退出；L 激光笔，P 画笔，B 黑屏，G 所有页面，输入页码按回车跳页。<br />
          演讲者视图会打开一个观众窗口：把它拖到投影仪或大屏上，双击全屏；这边看备注、下一页和计时。
        </p>
      </div>
    </main>
  );
}
