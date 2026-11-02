import { useEditor } from '../state/EditorContext';
import { dialogs } from '../state/dialogs';
import { InsertTools } from '../insert/InsertTools';
import { ToolButton, ToolGroup } from '../ui/ToolButton';
import { StyleMenu } from './StyleMenu';

/**
 * 功能区：标题栏下面一排带文字的大按钮，按用途分组——
 * 页面 | 插入（文本、形状、图片、表格、图表、图示、图标）| 设计（模板、风格、页码页脚、音乐）| AI。
 * 按钮只负责打开对话框或下拉面板；对话框由 App 统一管理（见 state/dialogs）。
 */
export function Ribbon() {
  const hasMusic = useEditor((s) => !!s.doc.music);
  return (
    <nav className="ribbon" aria-label="功能区">
      <ToolGroup label="页面">
        <ToolButton icon="newSlide" label="新建页面" title="在当前页后面添加一页" onClick={() => dialogs.open('add')} />
      </ToolGroup>
      <ToolGroup label="插入">
        <InsertTools />
      </ToolGroup>
      <ToolGroup label="设计">
        <ToolButton icon="templates" label="模板" title="换一套模板：整套页面和风格" onClick={() => dialogs.open('templates')} />
        <StyleMenu />
        <ToolButton icon="hash" label="页码页脚" title="页码、页脚文字和角标 Logo" onClick={() => dialogs.open('footer')} />
        <ToolButton icon="music" label="音乐" title="背景音乐" onClick={() => dialogs.open('music')}
          mark={hasMusic ? <span className="tool-mark" aria-label="已设置" /> : undefined} />
      </ToolGroup>
      <ToolGroup label="AI">
        <ToolButton icon="sparkles" label="AI 生成" title="写一句话，AI 生成整套演示" tone="accent" onClick={() => dialogs.open('ai-deck')} />
        <ToolButton icon="settings" label="AI 设置" title="选择 AI 服务、填写密钥" onClick={() => dialogs.open('ai-settings')} />
      </ToolGroup>
    </nav>
  );
}
