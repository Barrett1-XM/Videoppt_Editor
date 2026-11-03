import { replaceDocument } from '../../core/commands';
import { blankPresentation } from '../../core/io/samples';
import { useEditorStore } from '../state/EditorContext';
import { dialogs, type DialogName } from '../state/dialogs';
import { Icon, type IconName } from '../ui/Icon';
import { Modal } from '../ui/Modal';

interface StartOption {
  id: string;
  icon: IconName;
  title: string;
  description: string;
  /** 选了之后打开的对话框；没有时直接换成空白演示 */
  next?: DialogName;
}

const OPTIONS: readonly StartOption[] = [
  { id: 'blank', icon: 'fileNew', title: '空白演示', description: '一页标题页，其他从头开始做' },
  { id: 'template', icon: 'templates', title: '从模板开始', description: '发布会、比赛答辩、工作汇报……挑一套改内容', next: 'templates' },
  { id: 'ai', icon: 'sparkles', title: 'AI 生成', description: '写一句话说要讲什么，AI 写出整套页面', next: 'ai-deck' },
  { id: 'outline', icon: 'outline', title: '从大纲生成', description: '粘贴写好的大纲，每一段变成一页', next: 'outline' },
  { id: 'import', icon: 'fileImport', title: '导入 PowerPoint', description: '打开 .pptx，文字、图片、表格、图表都能接着改', next: 'import' },
];

/** 新建演示：五种开始方式。换掉当前演示前不再确认，因为随时可以撤销 */
export function NewDeckDialog({ onClose }: { onClose: () => void }) {
  const store = useEditorStore();
  const pick = (o: StartOption) => {
    if (o.next) { dialogs.open(o.next); return; }
    store.dispatch(replaceDocument(blankPresentation(), '新建演示'));
    onClose();
  };
  return (
    <Modal title="新建演示" onClose={onClose}>
      <div className="start-grid">
        {OPTIONS.map((o) => (
          <button key={o.id} type="button" className={'start-option' + (o.id === 'ai' ? ' accent' : '')} onClick={() => pick(o)}>
            <span className="start-icon"><Icon name={o.icon} size={22} /></span>
            <strong>{o.title}</strong>
            <span className="hint">{o.description}</span>
          </button>
        ))}
      </div>
      <p className="hint">新建会替换掉现在的演示（按 Ctrl+Z 可以找回）。想留一份，先用"文件 → 保存为工程文件"。</p>
    </Modal>
  );
}
