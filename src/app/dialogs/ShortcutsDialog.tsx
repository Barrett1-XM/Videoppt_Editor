import { Modal } from '../ui/Modal';
import { isMacPlatform, shortcutSheet } from '../shortcuts/keyLabels';

/** 快捷键一览：按分组列出全部快捷键（来自快捷键表，改了快捷键这里自动跟着变） */
export function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  const sheet = shortcutSheet(isMacPlatform());
  return (
    <Modal title="快捷键" onClose={onClose} wide>
      <div className="shortcut-sheet">
        {sheet.map(({ group, rows }) => (
          <section key={group} className="shortcut-group">
            <h4 className="shortcut-group-title">{group}</h4>
            <dl>
              {rows.map((r) => (
                <div key={r.label} className="shortcut-row">
                  <dt>{r.label}</dt>
                  <dd>
                    {r.combos.map((caps, i) => (
                      <span key={i} className="shortcut-combo">
                        {caps.map((k, j) => <kbd key={j} className="key">{k}</kbd>)}
                      </span>
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
      <p className="hint">按 <kbd className="key">?</kbd> 随时打开这一页。快捷键按 PowerPoint / WPS 的习惯设置。</p>
    </Modal>
  );
}
