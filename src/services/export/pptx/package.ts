import { NS, REL, XML_HEAD, esc, rgb, type PptxPage } from './xml';
import type { Rels } from './context';

/**
 * PPTX 里固定的部件：内容类型、关系、演示文稿、主题、母版、版式、备注母版、文档属性。
 * 母版和版式都是空白的：画面全部在每一页自己的背景和对象里，换到别的电脑上样子不变。
 */

export interface ThemeColors {
  /** 深色文字、浅色底（PowerPoint 主题的 dk1 / lt1） */
  dark: string;
  light: string;
  accent: string;
  /** 主题字体：标题、正文 */
  headingFont: string;
  bodyFont: string;
}

const hex = (css: string) => rgb(css).hex;

export function relsXml(rels: Rels | { id: string; type: string; target: string }[]): string {
  const list = Array.isArray(rels) ? rels : rels.list;
  return `${XML_HEAD}<Relationships xmlns="${NS.rels}">`
    + list.map((r) => `<Relationship Id="${r.id}" Type="${r.type}" Target="${esc(r.target)}"/>`).join('')
    + '</Relationships>';
}

export function contentTypes(o: { slides: number; notes: number[]; charts: number; media: string[] }): string {
  const exts = new Set(o.media.map((p) => p.split('.').pop()!));
  const mime: Record<string, string> = { png: 'image/png', jpeg: 'image/jpeg', gif: 'image/gif' };
  const defaults = [...exts].filter((e) => mime[e]).map((e) => `<Default Extension="${e}" ContentType="${mime[e]}"/>`).join('');
  const over = (part: string, type: string) => `<Override PartName="${part}" ContentType="application/vnd.openxmlformats-officedocument.${type}"/>`;
  const parts = [
    over('/ppt/presentation.xml', 'presentationml.presentation.main+xml'),
    over('/ppt/slideMasters/slideMaster1.xml', 'presentationml.slideMaster+xml'),
    over('/ppt/slideLayouts/slideLayout1.xml', 'presentationml.slideLayout+xml'),
    over('/ppt/notesMasters/notesMaster1.xml', 'presentationml.notesMaster+xml'),
    over('/ppt/theme/theme1.xml', 'theme+xml'),
    over('/ppt/theme/theme2.xml', 'theme+xml'),
    over('/ppt/presProps.xml', 'presentationml.presProps+xml'),
    over('/ppt/viewProps.xml', 'presentationml.viewProps+xml'),
    over('/ppt/tableStyles.xml', 'presentationml.tableStyles+xml'),
    over('/docProps/app.xml', 'extended-properties+xml'),
    '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>',
    ...Array.from({ length: o.slides }, (_, i) => over(`/ppt/slides/slide${i + 1}.xml`, 'presentationml.slide+xml')),
    ...o.notes.map((n) => over(`/ppt/notesSlides/notesSlide${n}.xml`, 'presentationml.notesSlide+xml')),
    ...Array.from({ length: o.charts }, (_, i) => over(`/ppt/charts/chart${i + 1}.xml`, 'drawingml.chart+xml')),
  ];
  return `${XML_HEAD}<Types xmlns="${NS.types}">`
    + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
    + '<Default Extension="xml" ContentType="application/xml"/>'
    + '<Default Extension="xlsx" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"/>'
    + defaults + parts.join('') + '</Types>';
}

export const rootRels = () => relsXml([
  { id: 'rId1', type: REL.officeDocument, target: 'ppt/presentation.xml' },
  { id: 'rId2', type: REL.coreProps, target: 'docProps/core.xml' },
  { id: 'rId3', type: REL.extProps, target: 'docProps/app.xml' },
]);

export function coreProps(title: string, creator: string): string {
  const now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  return `${XML_HEAD}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" `
    + 'xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" '
    + 'xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">'
    + `<dc:title>${esc(title)}</dc:title><dc:creator>${esc(creator)}</dc:creator><cp:lastModifiedBy>${esc(creator)}</cp:lastModifiedBy>`
    + `<dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified>`
    + '</cp:coreProperties>';
}

/** format 是页面格式的名字（PowerPoint 的"幻灯片大小"），如"16:9 宽屏" */
export function appProps(slides: number, app: string, format: string): string {
  return `${XML_HEAD}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" `
    + 'xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">'
    + `<Application>${esc(app)}</Application><Slides>${slides}</Slides><PresentationFormat>${esc(format)}</PresentationFormat></Properties>`;
}

/** presentation.xml：页面列表、页面尺寸 */
export function presentationXml(slideRIds: string[], page: PptxPage): string {
  const ids = slideRIds.map((rId, i) => `<p:sldId id="${256 + i}" r:id="${rId}"/>`).join('');
  return `${XML_HEAD}<p:presentation xmlns:a="${NS.a}" xmlns:r="${NS.r}" xmlns:p="${NS.p}" saveSubsetFonts="1">`
    + '<p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>'
    + '<p:notesMasterIdLst><p:notesMasterId r:id="rId2"/></p:notesMasterIdLst>'
    + `<p:sldIdLst>${ids}</p:sldIdLst>`
    + `<p:sldSz cx="${page.cx}" cy="${page.cy}"/><p:notesSz cx="6858000" cy="9144000"/>`
    + '<p:defaultTextStyle><a:defPPr><a:defRPr lang="zh-CN"/></a:defPPr></p:defaultTextStyle></p:presentation>';
}

export const presProps = () => `${XML_HEAD}<p:presentationPr xmlns:a="${NS.a}" xmlns:r="${NS.r}" xmlns:p="${NS.p}"/>`;
export const viewProps = () => `${XML_HEAD}<p:viewPr xmlns:a="${NS.a}" xmlns:r="${NS.r}" xmlns:p="${NS.p}">`
  + '<p:normalViewPr><p:restoredLeft sz="15620"/><p:restoredTop sz="94660"/></p:normalViewPr><p:gridSpacing cx="76200" cy="76200"/></p:viewPr>';
export const tableStyles = () => `${XML_HEAD}<a:tblStyleLst xmlns:a="${NS.a}" def="{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}"/>`;

/** 主题：配色（深色字、浅色底、主题色）和字体。PowerPoint 里新加的文字、形状按它取色 */
export function themeXml(t: ThemeColors, name = '演示主题'): string {
  const clr = (tag: string, css: string) => `<a:${tag}><a:srgbClr val="${hex(css)}"/></a:${tag}>`;
  const accents = [t.accent, '#2BB5A8', '#F2A93B', '#E8667A', '#8F6CF0', '#3B9AE8'];
  const fonts = (f: string) => `<a:latin typeface="${esc(f)}"/><a:ea typeface="${esc(f)}"/><a:cs typeface=""/>`;
  const phFill = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>';
  return `${XML_HEAD}<a:theme xmlns:a="${NS.a}" name="${esc(name)}"><a:themeElements>`
    + `<a:clrScheme name="${esc(name)}">${clr('dk1', t.dark)}${clr('lt1', t.light)}${clr('dk2', t.dark)}${clr('lt2', t.light)}`
    + accents.map((c, i) => clr(`accent${i + 1}`, c)).join('')
    + `${clr('hlink', t.accent)}${clr('folHlink', t.accent)}</a:clrScheme>`
    + `<a:fontScheme name="${esc(name)}"><a:majorFont>${fonts(t.headingFont)}</a:majorFont><a:minorFont>${fonts(t.bodyFont)}</a:minorFont></a:fontScheme>`
    + '<a:fmtScheme name="Office"><a:fillStyleLst>' + phFill + phFill + phFill + '</a:fillStyleLst>'
    + '<a:lnStyleLst>' + [6350, 12700, 19050].map((w) => `<a:ln w="${w}" cap="flat" cmpd="sng" algn="ctr">${phFill}<a:prstDash val="solid"/><a:miter lim="800000"/></a:ln>`).join('') + '</a:lnStyleLst>'
    + '<a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst>'
    + '<a:bgFillStyleLst>' + phFill + phFill + phFill + '</a:bgFillStyleLst></a:fmtScheme>'
    + '</a:themeElements><a:objectDefaults/><a:extraClrSchemeLst/></a:theme>';
}

const CLR_MAP = 'bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"';
const EMPTY_TREE = '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>'
  + '<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';
export const SP_TREE_HEAD = EMPTY_TREE;

const levelStyle = (tag: string) => `<p:${tag}><a:lvl1pPr><a:defRPr sz="1800" kern="1200"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill>`
  + '<a:latin typeface="+mn-lt"/><a:ea typeface="+mn-ea"/><a:cs typeface="+mn-cs"/></a:defRPr></a:lvl1pPr></p:' + tag + '>';

export function slideMasterXml(background: string): string {
  return `${XML_HEAD}<p:sldMaster xmlns:a="${NS.a}" xmlns:r="${NS.r}" xmlns:p="${NS.p}">`
    + `<p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="${hex(background)}"/></a:solidFill><a:effectLst/></p:bgPr></p:bg><p:spTree>${EMPTY_TREE}</p:spTree></p:cSld>`
    + `<p:clrMap ${CLR_MAP}/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst>`
    + `<p:txStyles>${levelStyle('titleStyle')}${levelStyle('bodyStyle')}${levelStyle('otherStyle')}</p:txStyles></p:sldMaster>`;
}

export const slideMasterRels = () => relsXml([
  { id: 'rId1', type: REL.slideLayout, target: '../slideLayouts/slideLayout1.xml' },
  { id: 'rId2', type: REL.theme, target: '../theme/theme1.xml' },
]);

export const slideLayoutXml = () => `${XML_HEAD}<p:sldLayout xmlns:a="${NS.a}" xmlns:r="${NS.r}" xmlns:p="${NS.p}" type="blank" preserve="1">`
  + `<p:cSld name="空白"><p:spTree>${EMPTY_TREE}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`;

export const slideLayoutRels = () => relsXml([{ id: 'rId1', type: REL.slideMaster, target: '../slideMasters/slideMaster1.xml' }]);

/** 备注母版：上面是幻灯片缩略图，下面是备注文字 */
export function notesMasterXml(): string {
  return `${XML_HEAD}<p:notesMaster xmlns:a="${NS.a}" xmlns:r="${NS.r}" xmlns:p="${NS.p}"><p:cSld><p:spTree>${EMPTY_TREE}`
    + notesPlaceholders(2) + '</p:spTree></p:cSld>'
    + `<p:clrMap ${CLR_MAP}/><p:notesStyle>${['lvl1pPr'].map((l) => `<a:${l} marL="0" algn="l"><a:defRPr sz="1200"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill>`
      + `<a:latin typeface="+mn-lt"/><a:ea typeface="+mn-ea"/></a:defRPr></a:${l}>`).join('')}</p:notesStyle></p:notesMaster>`;
}

export const notesMasterRels = () => relsXml([{ id: 'rId1', type: REL.theme, target: '../theme/theme2.xml' }]);

/** 备注页的两个占位符：幻灯片图像、备注正文。firstId 是第一个形状 id */
function notesPlaceholders(firstId: number, notes?: string): string {
  const image = `<p:sp><p:nvSpPr><p:cNvPr id="${firstId}" name="幻灯片图像占位符"/><p:cNvSpPr><a:spLocks noGrp="1" noRot="1" noChangeAspect="1"/></p:cNvSpPr>`
    + '<p:nvPr><p:ph type="sldImg"/></p:nvPr></p:nvSpPr>'
    + '<p:spPr><a:xfrm><a:off x="685800" y="1143000"/><a:ext cx="5486400" cy="3086100"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:sp>';
  const paras = notes === undefined ? '<a:p><a:endParaRPr lang="zh-CN"/></a:p>'
    : notes.split('\n').map((line) => `<a:p>${line ? `<a:r><a:rPr lang="zh-CN" dirty="0"/><a:t>${esc(line)}</a:t></a:r>` : ''}<a:endParaRPr lang="zh-CN" dirty="0"/></a:p>`).join('');
  const body = `<p:sp><p:nvSpPr><p:cNvPr id="${firstId + 1}" name="备注占位符"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr>`
    + '<p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr>'
    + '<p:spPr><a:xfrm><a:off x="685800" y="4400550"/><a:ext cx="5486400" cy="3600450"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>'
    + `<p:txBody><a:bodyPr/><a:lstStyle/>${paras}</p:txBody></p:sp>`;
  return image + body;
}

/** 一页的备注 */
export function notesSlideXml(notes: string): string {
  return `${XML_HEAD}<p:notes xmlns:a="${NS.a}" xmlns:r="${NS.r}" xmlns:p="${NS.p}"><p:cSld><p:spTree>${EMPTY_TREE}`
    + notesPlaceholders(2, notes) + '</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:notes>';
}

export const notesSlideRels = (slide: number) => relsXml([
  { id: 'rId1', type: REL.notesMaster, target: '../notesMasters/notesMaster1.xml' },
  { id: 'rId2', type: REL.slide, target: `../slides/slide${slide}.xml` },
]);
