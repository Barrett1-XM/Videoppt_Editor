/** 演讲备注（Slide.notes）的规则：纯文字，换行统一成 \n，太长的截掉，只有空白等于没有 */

/** 一页备注最多这么多字（大约讲 15 分钟的稿子） */
export const NOTES_MAX = 5000;

export function normalizeNotes(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const text = raw.replace(/\r\n?/g, '\n').slice(0, NOTES_MAX);
  return text.trim() ? text : undefined;
}
