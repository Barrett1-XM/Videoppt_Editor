import { TemplateCatalog, type TemplateDef } from '../core/templates';
import { PITCH_TEMPLATES } from './pitch';
import { LAUNCH_TEMPLATES } from './launch';
import { REVIEW_TEMPLATES } from './review';
import { EVENT_TEMPLATES } from './event';
import { BRAND_TEMPLATES } from './brand';
import { COURSE_TEMPLATES } from './course';
import { DEFENSE_TEMPLATES } from './defense';

/**
 * 内置模板：纯数据（主题色、节奏、音乐、每种页面的默认镜头/转场/动画、示例内容），不含渲染代码。
 * 新增模板：在对应分类的文件里加一项即可；以后的在线模板商店也通过 TemplateCatalog.register 接入。
 */
export const BUILTIN_TEMPLATES: TemplateDef[] = [
  ...LAUNCH_TEMPLATES, ...PITCH_TEMPLATES, ...REVIEW_TEMPLATES, ...EVENT_TEMPLATES, ...BRAND_TEMPLATES, ...COURSE_TEMPLATES,
  ...DEFENSE_TEMPLATES,
];

/** 启动时调用一次（在登记效果之后） */
export function registerTemplates(templates: TemplateDef[] = BUILTIN_TEMPLATES) {
  for (const t of templates) TemplateCatalog.register(t);
}
