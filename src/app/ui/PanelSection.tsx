import type { ReactNode } from 'react';

/** 属性面板里的一组设置：标题（可带"模板默认"之类的标记）+ 内容 */
export function PanelSection({ title, badge, children }: { title: string; badge?: ReactNode; children: ReactNode }) {
  return (
    <section className="panel-section">
      <h4 className="section-title">
        {title}
        {badge && <span className="badge">{badge}</span>}
      </h4>
      {children}
    </section>
  );
}
