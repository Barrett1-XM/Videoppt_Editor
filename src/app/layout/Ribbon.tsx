import { useEditor } from '../state/EditorContext';
import { dialogs } from '../state/dialogs';
import { InsertTools } from '../insert/InsertTools';
import { ToolButton, ToolGroup } from '../ui/ToolButton';
import { StyleMenu } from './StyleMenu';
import { ViewMenu } from './ViewMenu';
import { useEditorStore } from '../state/EditorContext';
import { findPanel } from '../state/findPanel';
import { useFormatPainter } from '../state/formatPainter';
import { useViewPrefs, viewPrefs } from '../state/viewPrefs';
import { canPickFormat, toggleFormatPainter } from '../actions/formatPainter';
import { closeMasterView, openMasterView } from '../actions/master';
import { isMasterSlideId } from '../../core/master';

/**
 * 功能区：标题栏下面一排带文字的大按钮，按用途分组——
 * 页面 | 编辑（查找、替换、格式刷）| 插入（文本、形状、图片、表格、图表、图示、图标）| 设计（模板、风格、品牌、页码页脚、音乐）|
 * 视图（页面浏览、母版、标尺、网格和参考线）| AI。
 * 按钮只负责打开对话框或下拉面板；对话框由 App 统一管理（见 state/dialogs）。
 */
export function Ribbon() {
  const store = useEditorStore();
  const hasMusic = useEditor((s) => !!s.doc.music);
  const hasBrand = useEditor((s) => !!s.doc.brand);
  const master = useEditor((s) => isMasterSlideId(s.selectedId));
  // 订阅选择：选中一个自由元素时格式刷才能用
  useEditor((s) => s.selection);
  const painter = useFormatPainter();
  const prefs = useViewPrefs();
  const sorter = prefs.view === 'sorter';
  return (
    <nav className="ribbon" aria-label="功能区">
      <ToolGroup label="页面">
        <ToolButton icon="newSlide" label="新建页面" title="在当前页后面添加一页" onClick={() => dialogs.open('add')} />
      </ToolGroup>
      <ToolGroup label="编辑">
        <ToolButton icon="search" label="查找" title="在整份演示里查找文字（Ctrl+F）" onClick={() => findPanel.open(false)} />
        <ToolButton icon="replace" label="替换" title="查找并替换文字，也查备注（Ctrl+H）" onClick={() => findPanel.open(true)} />
        <ToolButton icon="brush" label="格式刷" active={!!painter} disabled={!painter && !canPickFormat(store)}
          title={'把选中元素的样子刷到别的元素上：单击刷一次，双击连着刷（Esc 收起）。Ctrl+Shift+C / V 复制、粘贴格式'}
          onClick={() => toggleFormatPainter(store)} onDoubleClick={() => toggleFormatPainter(store, true)} />
      </ToolGroup>
      <ToolGroup label="插入">
        <InsertTools />
      </ToolGroup>
      <ToolGroup label="设计">
        <ToolButton icon="templates" label="模板" title="换一套模板：整套页面和风格" onClick={() => dialogs.open('templates')} />
        <StyleMenu />
        <ToolButton icon="brand" label="品牌" title="品牌套件：品牌色、标题字体、Logo，一键套到整份演示；也能从 PowerPoint 导入" onClick={() => dialogs.open('brand')}
          mark={hasBrand ? <span className="tool-mark" aria-label="已设置" /> : undefined} />
        <ToolButton icon="hash" label="页码页脚" title="页码、页脚文字和角标 Logo" onClick={() => dialogs.open('footer')} />
        <ToolButton icon="music" label="音乐" title="背景音乐" onClick={() => dialogs.open('music')}
          mark={hasMusic ? <span className="tool-mark" aria-label="已设置" /> : undefined} />
      </ToolGroup>
      <ToolGroup label="视图">
        <ToolButton icon="sorter" label="页面浏览" active={sorter} title="所有页面排成网格：调顺序、分节、一次改很多页"
          onClick={() => { closeMasterView(store); viewPrefs.set({ view: sorter ? 'normal' : 'sorter' }); }} />
        <ToolButton icon="master" label="母版" active={master} title="编辑母版：放在母版上的 Logo、色条、背景每一页都有，改一处全部跟着变"
          onClick={() => (master ? closeMasterView(store) : openMasterView(store))} />
        <ToolButton icon="ruler" label="标尺" active={prefs.rulers} title="显示标尺；从标尺往画面上拖，拖出参考线" onClick={() => viewPrefs.toggle('rulers')} />
        <ViewMenu />
      </ToolGroup>
      <ToolGroup label="AI">
        <ToolButton icon="sparkles" label="AI 生成" title="写一句话，AI 生成整套演示" tone="accent" onClick={() => dialogs.open('ai-deck')} />
        <ToolButton icon="settings" label="AI 设置" title="选择 AI 服务、填写密钥" onClick={() => dialogs.open('ai-settings')} />
      </ToolGroup>
    </nav>
  );
}
