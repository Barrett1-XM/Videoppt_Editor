import type { Presentation } from '../../core/model/types';
import { PROJECT_EXTENSION, parseProject, serializeProject } from '../../core/io/projectFile';
import { saveFile } from '../../services/platform/saveFile';

/** 界面上的"文件"操作，菜单和快捷键共用 */

export function saveProjectFile(doc: Presentation) {
  return saveFile(`${doc.title || '演示'}${PROJECT_EXTENSION}`, new Blob([serializeProject(doc)], { type: 'application/json' }));
}

export async function openProjectFile(file: File): Promise<Presentation> {
  return parseProject(await file.text());
}
