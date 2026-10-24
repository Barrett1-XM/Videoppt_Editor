/** 数字格式化：千分位 + 固定小数位。纯函数，数字滚动、数据组、对比、图表共用。 */
export function formatNumber(v: number, decimals: number) {
  const s = v.toFixed(decimals);
  const [i, d] = s.split('.');
  return i.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (d ? '.' + d : '');
}
