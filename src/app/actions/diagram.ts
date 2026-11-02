/**
 * 选中属性面板里图示第 index 项的输入框（双击画面上的那一项时）。
 * 选中图示后属性面板下一帧才换成图示的面板，所以等两帧再找输入框。
 */
export function focusDiagramItem(index: number) {
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const input = document.querySelectorAll<HTMLInputElement>('.diagram-item-row input')[index];
    if (!input) return;
    input.scrollIntoView({ block: 'nearest' });
    input.focus();
    input.select();
  }));
}
