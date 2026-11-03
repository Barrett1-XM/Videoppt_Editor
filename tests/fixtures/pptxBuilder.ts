import { zip, type ZipEntry } from '../../src/services/export/zip';

/**
 * 测试用：拼一个最小的 .pptx（PowerPoint 能打开的结构），幻灯片的形状树由测试自己写。
 * 主题：dk1 黑、lt1 白、accent1 #4472c4；母版标题 44 磅、正文 28 磅带圆点；版式 1 有标题和正文占位符。
 */

const NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

export const EMU = 914400;

export interface FixtureSlide {
  /** p:spTree 里的形状（不含 nvGrpSpPr、grpSpPr） */
  shapes: string;
  /** <p:sld> 上的属性 */
  attrs?: string;
  /** p:cSld 里、spTree 前面的 <p:bg> */
  bg?: string;
  /** spTree 后面的东西（转场） */
  after?: string;
  notes?: string;
  /** 额外的关系：rId → [类型最后一段, 目标] */
  rels?: Record<string, [string, string]>;
}

export interface FixtureOptions {
  size?: [number, number];
  title?: string;
  /** 额外放进包里的文件 */
  files?: Record<string, Uint8Array | string>;
  /** 母版上的装饰形状 */
  masterShapes?: string;
  /** 母版用的图片（关系 rIdImg → ../media/master1.png） */
  masterImage?: Uint8Array;
}

const rels = (list: [string, string, string][]) =>
  `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list
    .map(([id, type, target]) => `<Relationship Id="${id}" Type="${REL}/${type}" Target="${target}"/>`)
    .join('')}</Relationships>`;

const tree = (shapes: string) => `<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>${shapes}</p:spTree>`;

const THEME = `<?xml version="1.0"?><a:theme ${NS} name="Office"><a:themeElements><a:clrScheme name="Office">
<a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1><a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1>
<a:dk2><a:srgbClr val="44546A"/></a:dk2><a:lt2><a:srgbClr val="E7E6E6"/></a:lt2>
<a:accent1><a:srgbClr val="4472C4"/></a:accent1><a:accent2><a:srgbClr val="ED7D31"/></a:accent2>
<a:accent3><a:srgbClr val="A5A5A5"/></a:accent3><a:accent4><a:srgbClr val="FFC000"/></a:accent4>
<a:accent5><a:srgbClr val="5B9BD5"/></a:accent5><a:accent6><a:srgbClr val="70AD47"/></a:accent6>
<a:hlink><a:srgbClr val="0563C1"/></a:hlink><a:folHlink><a:srgbClr val="954F72"/></a:folHlink></a:clrScheme>
<a:fontScheme name="Office"><a:majorFont><a:latin typeface="Calibri Light"/><a:ea typeface=""/><a:cs typeface=""/><a:font script="Hans" typeface="等线 Light"/></a:majorFont>
<a:minorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/><a:font script="Hans" typeface="宋体"/></a:minorFont></a:fontScheme>
</a:themeElements></a:theme>`;

const master = (shapes: string) => `<?xml version="1.0"?><p:sldMaster ${NS}><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg>${tree(`
<p:sp><p:nvSpPr><p:cNvPr id="2" name="Title"/><p:cNvSpPr/><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr>
<p:spPr><a:xfrm><a:off x="838200" y="365125"/><a:ext cx="10515600" cy="1325563"/></a:xfrm></p:spPr>
<p:txBody><a:bodyPr anchor="ctr"/><a:lstStyle/><a:p><a:r><a:t>Title</a:t></a:r></a:p></p:txBody></p:sp>
<p:sp><p:nvSpPr><p:cNvPr id="3" name="Body"/><p:cNvSpPr/><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr>
<p:spPr><a:xfrm><a:off x="838200" y="1825625"/><a:ext cx="10515600" cy="4351338"/></a:xfrm></p:spPr>
<p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:t>Body</a:t></a:r></a:p></p:txBody></p:sp>
<p:sp><p:nvSpPr><p:cNvPr id="4" name="Num"/><p:cNvSpPr/><p:nvPr><p:ph type="sldNum" idx="12"/></p:nvPr></p:nvSpPr>
<p:spPr><a:xfrm><a:off x="8610600" y="6356350"/><a:ext cx="2743200" cy="365125"/></a:xfrm></p:spPr>
<p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:fld type="slidenum"><a:t>‹#›</a:t></a:fld></a:p></p:txBody></p:sp>${shapes}`)}</p:cSld>
<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>
<p:txStyles>
<p:titleStyle><a:lvl1pPr algn="l"><a:lnSpc><a:spcPct val="90000"/></a:lnSpc><a:defRPr sz="4400"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="+mj-lt"/><a:ea typeface="+mj-ea"/></a:defRPr></a:lvl1pPr></p:titleStyle>
<p:bodyStyle><a:lvl1pPr marL="228600" indent="-228600"><a:buFont typeface="Arial"/><a:buChar char="•"/><a:defRPr sz="2800"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="+mn-lt"/><a:ea typeface="+mn-ea"/></a:defRPr></a:lvl1pPr>
<a:lvl2pPr marL="685800" indent="-228600"><a:buChar char="•"/><a:defRPr sz="2400"/></a:lvl2pPr></p:bodyStyle>
<p:otherStyle><a:lvl1pPr><a:defRPr sz="1800"/></a:lvl1pPr></p:otherStyle>
</p:txStyles></p:sldMaster>`;

const LAYOUT = `<?xml version="1.0"?><p:sldLayout ${NS} type="obj"><p:cSld name="Title and Content">${tree(`
<p:sp><p:nvSpPr><p:cNvPr id="2" name="Title 1"/><p:cNvSpPr/><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:spPr/>
<p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:t>Click</a:t></a:r></a:p></p:txBody></p:sp>
<p:sp><p:nvSpPr><p:cNvPr id="3" name="Content 2"/><p:cNvSpPr/><p:nvPr><p:ph idx="1"/></p:nvPr></p:nvSpPr><p:spPr/>
<p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:t>Click</a:t></a:r></a:p></p:txBody></p:sp>`)}</p:cSld></p:sldLayout>`;

const slideXml = (s: FixtureSlide) =>
  `<?xml version="1.0"?><p:sld ${NS} xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" xmlns:p14="http://schemas.microsoft.com/office/powerpoint/2010/main" xmlns:p159="http://schemas.microsoft.com/office/powerpoint/2015/09/main"${s.attrs ? ' ' + s.attrs : ''}><p:cSld>${s.bg ?? ''}${tree(s.shapes)}</p:cSld>${s.after ?? ''}</p:sld>`;

const notesXml = (text: string) => `<?xml version="1.0"?><p:notes ${NS}><p:cSld>${tree(`
<p:sp><p:nvSpPr><p:cNvPr id="2" name="Slide Image"/><p:cNvSpPr/><p:nvPr><p:ph type="sldImg"/></p:nvPr></p:nvSpPr><p:spPr/></p:sp>
<p:sp><p:nvSpPr><p:cNvPr id="3" name="Notes"/><p:cNvSpPr/><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr><p:spPr/>
<p:txBody><a:bodyPr/><a:lstStyle/>${text.split('\n').map((l) => `<a:p><a:r><a:t>${l}</a:t></a:r></a:p>`).join('')}</p:txBody></p:sp>`)}</p:cSld></p:notes>`;

/** 拼出 .pptx 的字节 */
export function buildPptx(slides: FixtureSlide[], o: FixtureOptions = {}): Uint8Array {
  const [cx, cy] = o.size ?? [12192000, 6858000];
  const entries: ZipEntry[] = [
    { path: '[Content_Types].xml', data: '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>' },
    { path: '_rels/.rels', data: rels([['rId1', 'officeDocument', 'ppt/presentation.xml'], ['rId2', 'metadata/core-properties', 'docProps/core.xml']]) },
    {
      path: 'docProps/core.xml',
      data: `<?xml version="1.0"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/">${o.title ? `<dc:title>${o.title}</dc:title>` : ''}</cp:coreProperties>`,
    },
    {
      path: 'ppt/presentation.xml',
      data: `<?xml version="1.0"?><p:presentation ${NS}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${slides
        .map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 10}"/>`)
        .join('')}</p:sldIdLst><p:sldSz cx="${cx}" cy="${cy}"/><p:notesSz cx="6858000" cy="9144000"/>
<p:defaultTextStyle><a:lvl1pPr><a:defRPr sz="1800"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="+mn-lt"/><a:ea typeface="+mn-ea"/></a:defRPr></a:lvl1pPr></p:defaultTextStyle></p:presentation>`,
    },
    { path: 'ppt/_rels/presentation.xml.rels', data: rels([['rId1', 'slideMaster', 'slideMasters/slideMaster1.xml'], ...slides.map((_, i): [string, string, string] => [`rId${i + 10}`, 'slide', `slides/slide${i + 1}.xml`])]) },
    { path: 'ppt/slideMasters/slideMaster1.xml', data: master(o.masterShapes ?? '') },
    {
      path: 'ppt/slideMasters/_rels/slideMaster1.xml.rels',
      data: rels([
        ['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'],
        ['rId2', 'theme', '../theme/theme1.xml'],
        ...(o.masterImage ? [['rIdImg', 'image', '../media/master1.png'] as [string, string, string]] : []),
      ]),
    },
    { path: 'ppt/slideLayouts/slideLayout1.xml', data: LAYOUT },
    { path: 'ppt/slideLayouts/_rels/slideLayout1.xml.rels', data: rels([['rId1', 'slideMaster', '../slideMasters/slideMaster1.xml']]) },
    { path: 'ppt/theme/theme1.xml', data: THEME },
  ];
  slides.forEach((s, i) => {
    const n = i + 1;
    const list: [string, string, string][] = [['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml']];
    if (s.notes !== undefined) {
      list.push(['rIdN', 'notesSlide', `../notesSlides/notesSlide${n}.xml`]);
      entries.push({ path: `ppt/notesSlides/notesSlide${n}.xml`, data: notesXml(s.notes) });
    }
    for (const [id, [type, target]] of Object.entries(s.rels ?? {})) list.push([id, type, target]);
    entries.push({ path: `ppt/slides/slide${n}.xml`, data: slideXml(s) }, { path: `ppt/slides/_rels/slide${n}.xml.rels`, data: rels(list) });
  });
  if (o.masterImage) entries.push({ path: 'ppt/media/master1.png', data: o.masterImage });
  for (const [p, data] of Object.entries(o.files ?? {})) entries.push({ path: p, data });
  return zip(entries);
}

/** 一个 1×1 的 PNG */
export const PNG_1PX = Uint8Array.from(
  atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='),
  (c) => c.charCodeAt(0),
);

/** 一个文本框 */
export function textBox(o: { x: number; y: number; cx: number; cy: number; text: string; rPr?: string; fill?: string; pPr?: string; bodyPr?: string; id?: number }): string {
  return `<p:sp><p:nvSpPr><p:cNvPr id="${o.id ?? 10}" name="TextBox"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>
<p:spPr><a:xfrm><a:off x="${o.x}" y="${o.y}"/><a:ext cx="${o.cx}" cy="${o.cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr>
<p:txBody><a:bodyPr ${o.bodyPr ?? 'wrap="square"'}><a:spAutoFit/></a:bodyPr><a:lstStyle/>${o.text
    .split('\n')
    .map((l) => `<a:p>${o.pPr ?? ''}<a:r><a:rPr lang="zh-CN" ${o.rPr ?? ''}>${o.fill ?? ''}</a:rPr><a:t>${l}</a:t></a:r></a:p>`)
    .join('')}</p:txBody></p:sp>`;
}

/** 一个预设形状 */
export function shape(o: { prst: string; x: number; y: number; cx: number; cy: number; fill?: string; ln?: string; text?: string; xfrm?: string; name?: string; geom?: string }): string {
  return `<p:sp><p:nvSpPr><p:cNvPr id="20" name="${o.name ?? 'Shape'}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>
<p:spPr><a:xfrm ${o.xfrm ?? ''}><a:off x="${o.x}" y="${o.y}"/><a:ext cx="${o.cx}" cy="${o.cy}"/></a:xfrm>${o.geom ?? `<a:prstGeom prst="${o.prst}"><a:avLst/></a:prstGeom>`}${o.fill ?? ''}${o.ln ?? ''}</p:spPr>
${o.text ? `<p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="zh-CN"/><a:t>${o.text}</a:t></a:r></a:p></p:txBody>` : ''}</p:sp>`;
}
