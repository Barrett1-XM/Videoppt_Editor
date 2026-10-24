import { useMemo, useState } from 'react';
import { EffectCatalog } from '../../core/effects/catalog';
import { OUTLINE_EXAMPLE, presentationFromOutline } from '../../core/io/outline';
import type { Presentation } from '../../core/model/types';
import { Modal } from '../ui/Modal';

export function OutlineDialog({ accent, onApply, onClose }: { accent: string; onApply: (d: Presentation) => void; onClose: () => void }) {
  const [text, setText] = useState(OUTLINE_EXAMPLE);
  const preview = useMemo(() => presentationFromOutline(text, accent), [text, accent]);
  return (
    <Modal title="从大纲一键生成" onClose={onClose}>
      <p className="hint lead">
        每行一页。第一行是开场标题；“章节：01 | 名称 | 说明”变成章节页；“金句：一句话 | 出处”变成金句；
        含数字的行变成数字滚动；“A 40 vs B 100 分”变成对比；以 - 开头的几行（最多 5 行）变成要点；
        “结尾：品牌 | 标语”变成 Logo 收尾；其他行变成产品亮相（用 | 分隔标题和说明）。
      </p>
      <textarea id="outline-text" className="outline" rows={12} value={text} onChange={(e) => setText(e.target.value)} />
      <div className="outline-preview">
        将生成 {preview.slides.length} 页：{preview.slides.map((s) => EffectCatalog.get(s.effect)?.name).join(' → ')}
      </div>
      <div className="modal-foot">
        <button className="btn ghost" onClick={onClose}>取消</button>
        <button className="btn primary" onClick={() => onApply(preview)}>生成（可撤销）</button>
      </div>
    </Modal>
  );
}
