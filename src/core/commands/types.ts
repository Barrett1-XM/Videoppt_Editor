import type { Presentation } from '../model/types';

/**
 * 命令：对文档的一次修改。界面上所有改动都必须变成命令交给 EditorStore.dispatch，
 * 这样撤销/重做、自动保存、以后的协同编辑和操作日志，都只需要在一个地方实现。
 *
 * 文档是不可变数据：run 返回新文档（没变就原样返回旧对象）。
 */
export interface Command {
  /** 给用户看的名字，例如"删除页面"（用于撤销菜单、操作记录） */
  label: string;
  /**
   * 合并键：连续的、键相同的命令在历史里合并成一步。
   * 例如连续输入同一个文本框，只算一次撤销。
   */
  mergeKey?: string;
  run(doc: Presentation): Presentation;
  /** 执行后应选中哪一页（不填则保持当前选择） */
  select?(after: Presentation, before: Presentation): string | null | undefined;
  /** 执行后应选中页面里的哪些东西（引用见 core/objects/items.ts；不填则保持当前选择） */
  selectItems?(after: Presentation): string[] | undefined;
}
