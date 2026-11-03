import { describe, expect, it } from 'vitest';
import type { ChartObject, DiagramObject, ImageObject, LineObject, ShapeObject, SlideObject, TableObject, TextObject } from '../src/core/model/types';
import { parseXml, path } from '../src/services/import/pptx/xml';
import { unzip } from '../src/services/import/pptx/unzip';
import { ThemeColors, readColor } from '../src/services/import/pptx/colors';
import { PageMapper, groupMap, nearestAspect, IDENTITY } from '../src/services/import/pptx/geometry';
import { fontIdOf } from '../src/services/import/pptx/text';
import { layoutOf } from '../src/services/import/pptx/smartart';
import { ImportError, importPptx } from '../src/services/import/pptx/PptxImporter';
import { styledSlide } from '../src/core/templates';
import { zip } from '../src/services/export/zip';
import { EMU, PNG_1PX, buildPptx, shape, textBox, type FixtureSlide } from './fixtures/pptxBuilder';

/** v1.14：导入 PowerPoint */

const k169 = 11.2 / 12192000;
const pt = (v: number) => v * 12700 * k169;

async function importSlides(slides: FixtureSlide[], o: Parameters<typeof buildPptx>[1] = {}) {
  return importPptx(buildPptx(slides, o), '季度汇报.pptx');
}
const objectsOf = async (s: FixtureSlide, o: Parameters<typeof buildPptx>[1] = {}) => (await importSlides([s], o)).doc.slides[0].objects ?? [];
const byKind = <K extends SlideObject['kind']>(list: SlideObject[], kind: K) => list.filter((o) => o.kind === kind) as Extract<SlideObject, { kind: K }>[];

describe('读包：ZIP、XML、颜色、坐标', () => {
  it('XML：命名空间前缀、属性、实体、CDATA、自闭合', () => {
    const root = parseXml('<?xml version="1.0"?><p:sld a="1&amp;2"><!-- x --><a:t>A &lt;B&gt; &#x4E2D;</a:t><a:br/><c><![CDATA[<raw>]]></c></p:sld>');
    expect(root.name).toBe('p:sld');
    expect(root.attrs.a).toBe('1&2');
    expect(path(root, 'a:t')?.text).toBe('A <B> 中');
    expect(root.children.map((c) => c.name)).toEqual(['a:t', 'a:br', 'c']);
    expect(path(root, 'c')?.text).toBe('<raw>');
  });

  it('ZIP：存储和 deflate 压缩的文件都能解开', async () => {
    const text = '发布会'.repeat(200);
    const stored = await unzip(zip([{ path: 'a.txt', data: text }]));
    expect(new TextDecoder().decode(stored.get('a.txt'))).toBe(text);
    // 手工拼一个 deflate 压缩的 ZIP：把存储方式的包里的数据换成压缩后的
    const raw = new TextEncoder().encode(text);
    const deflated = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
    const pkg = zip([{ path: 'b.txt', data: deflated }]);
    const v = new DataView(pkg.buffer);
    const central = v.getUint32(pkg.length - 22 + 16, true);
    v.setUint16(8, 8, true); // 本地头：压缩方式
    v.setUint16(central + 10, 8, true); // 中央目录：压缩方式
    v.setUint32(central + 24, raw.length, true); // 原始大小
    expect(new TextDecoder().decode((await unzip(pkg)).get('b.txt'))).toBe(text);
  });

  it('颜色：主题色经过颜色映射，亮度、透明度修饰', () => {
    const master = parseXml('<p:sldMaster><p:clrMap bg1="lt1" tx1="dk1"/></p:sldMaster>');
    const theme = new ThemeColors({ dk1: '#000000', lt1: '#ffffff', accent1: '#4472c4' }, { ...master.children[0].attrs });
    const c = (xml: string) => readColor(parseXml(xml), theme);
    expect(c('<a:schemeClr val="tx1"/>')?.hex).toBe('#000000');
    expect(c('<a:schemeClr val="bg1"><a:lumMod val="50000"/></a:schemeClr>')?.hex).toBe('#808080');
    expect(c('<a:srgbClr val="FF0000"><a:alpha val="40000"/></a:srgbClr>')).toEqual({ hex: '#ff0000', alpha: 0.4 });
    expect(c('<a:schemeClr val="accent1"><a:lumMod val="20000"/><a:lumOff val="80000"/></a:schemeClr>')?.hex).toBe('#dae3f3');
  });

  it('页面：按最接近的画面比例放进画面，4:3 的页面等比放大', () => {
    expect(nearestAspect(12192000, 6858000)).toBe('16:9');
    expect(nearestAspect(9144000, 6858000)).toBe('4:3');
    expect(nearestAspect(24384000, 6858000)).toBe('32:9');
    const page = new PageMapper(12192000, 6858000, 16 / 9);
    expect(page.box({ x: 0, y: 0, cx: 12192000, cy: 6858000, rot: 0, flipH: false, flipV: false })).toEqual({ x: 0, y: 0, w: 11.2, h: 6.3, rotation: 0 });
    expect(page.pt(540)).toBeCloseTo(6.3);
    const old = new PageMapper(9144000, 6858000, 4 / 3);
    expect(old.len(9144000)).toBeCloseTo(11.2);
    expect(old.pt(18)).toBeCloseTo(0.28);
  });

  it('组合：子坐标按 chOff/chExt 缩放，组合翻转、旋转带上成员', () => {
    const xfrm = parseXml('<a:xfrm><a:off x="1000" y="1000"/><a:ext cx="2000" cy="2000"/><a:chOff x="0" y="0"/><a:chExt cx="4000" cy="4000"/></a:xfrm>');
    const map = groupMap(xfrm, IDENTITY);
    expect(map({ x: 2000, y: 2000, cx: 2000, cy: 2000, rot: 10, flipH: false, flipV: false })).toMatchObject({ x: 2000, y: 2000, cx: 1000, cy: 1000, rot: 10 });
    const turned = groupMap(parseXml('<a:xfrm rot="5400000"><a:off x="0" y="0"/><a:ext cx="200" cy="200"/><a:chOff x="0" y="0"/><a:chExt cx="200" cy="200"/></a:xfrm>'), IDENTITY);
    const f = turned({ x: 150, y: 100, cx: 0, cy: 0, rot: 0, flipH: false, flipV: false });
    // 右边中点 (150,100) 绕中心 (100,100) 顺时针转 90° → 下边中点 (100,150)
    expect(f.x).toBeCloseTo(100);
    expect(f.y).toBeCloseTo(150);
    expect(f.rot).toBe(90);
  });

  it('字体名对上字体目录；SmartArt 版式名对上图示版式', () => {
    expect(fontIdOf('Noto Serif SC')).toBe('noto-serif');
    expect(fontIdOf('宋体')).toBe('noto-serif');
    expect(fontIdOf('华文行楷')).toBe('zhimangxing');
    expect(fontIdOf('Microsoft YaHei')).toBe('system');
    expect(layoutOf('urn:microsoft.com/office/officeart/2005/8/layout/orgChart1')).toBe('hierarchy');
    expect(layoutOf('urn:microsoft.com/office/officeart/2005/8/layout/cycle2')).toBe('cycle');
    expect(layoutOf('urn:microsoft.com/office/officeart/2005/8/layout/default')).toBe('process');
  });
});

describe('导入：文字', () => {
  it('文本框的位置、字号、加粗、颜色；文字边距从框里扣掉', async () => {
    const [t] = byKind(await objectsOf({ shapes: textBox({ x: EMU, y: EMU, cx: 4 * EMU, cy: EMU, text: 'Hello', rPr: 'sz="2400" b="1"', fill: '<a:solidFill><a:srgbClr val="FF0000"/></a:solidFill>' }) }), 'text');
    expect(t.x).toBeCloseTo(-5.6 + 3 * EMU * k169);
    expect(t.y).toBeCloseTo(3.15 - 1.5 * EMU * k169);
    expect(t.w).toBeCloseTo((4 * EMU - 2 * 91440) * k169);
    expect(t.h).toBeUndefined(); // 自动调整高度
    expect(t.style.size).toBeCloseTo(pt(24), 2);
    expect(t.style.weight).toBe(700);
    expect(t.style.color).toBe('#ff0000');
    expect(t.style.font).toBe('system'); // Calibri
    expect(t.text).toEqual([{ runs: [{ text: 'Hello' }] }]);
  });

  it('中文用主题的中文字体（宋体 → 思源宋体）；一段里不同格式的文字分开记', async () => {
    const xml = `<p:sp><p:nvSpPr><p:cNvPr id="5" name="t"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>
<p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${4 * EMU}" cy="${EMU}"/></a:xfrm><a:prstGeom prst="rect"/><a:noFill/></p:spPr>
<p:txBody><a:bodyPr anchor="b" lIns="0" tIns="0" rIns="0" bIns="0"/><a:lstStyle/><a:p><a:pPr algn="ctr"/><a:r><a:rPr sz="2000"/><a:t>你好</a:t></a:r><a:r><a:rPr sz="2000" i="1"><a:solidFill><a:schemeClr val="accent1"/></a:solidFill></a:rPr><a:t>世界</a:t></a:r><a:br/><a:r><a:rPr sz="3000"/><a:t>下一行</a:t></a:r></a:p></p:txBody></p:sp>`;
    const [t] = byKind(await objectsOf({ shapes: xml }), 'text');
    expect(t.style).toMatchObject({ font: 'noto-serif', align: 'center', valign: 'bottom' });
    expect(t.h).toBeCloseTo(EMU * k169);
    expect(t.text[0].runs).toEqual([{ text: '你好' }, { text: '世界', italic: true, color: '#4472c4' }]);
    expect(t.text[1].runs[0]).toMatchObject({ text: '下一行', size: expect.closeTo(pt(30), 2) });
  });

  it('占位符：位置、字号、竖直居中从版式和母版继承；正文的项目符号和级别', async () => {
    const title = `<p:sp><p:nvSpPr><p:cNvPr id="2" name="Title 1"/><p:cNvSpPr/><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:spPr/>
<p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="zh-CN"/><a:t>发布会</a:t></a:r></a:p></p:txBody></p:sp>`;
    const body = `<p:sp><p:nvSpPr><p:cNvPr id="3" name="Content"/><p:cNvSpPr/><p:nvPr><p:ph idx="1"/></p:nvPr></p:nvSpPr><p:spPr/>
<p:txBody><a:bodyPr><a:normAutofit fontScale="50000"/></a:bodyPr><a:lstStyle/><a:p><a:r><a:t>第一点</a:t></a:r></a:p><a:p><a:pPr lvl="1"/><a:r><a:t>细节</a:t></a:r></a:p></p:txBody></p:sp>`;
    const empty = `<p:sp><p:nvSpPr><p:cNvPr id="4" name="Sub"/><p:cNvSpPr/><p:nvPr><p:ph type="body" idx="2"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr/></a:p></p:txBody></p:sp>`;
    const [t, b, ...rest] = byKind(await objectsOf({ shapes: title + body + empty }), 'text');
    expect(rest).toEqual([]); // 空的占位符不导入
    expect(t.style.size).toBeCloseTo(pt(44), 2);
    expect(t.style.valign).toBe('middle');
    expect(t.style.lineHeight).toBeCloseTo(1.08);
    expect(t.y).toBeCloseTo(3.15 - (365125 + 1325563 / 2) * k169);
    expect(b.style.size).toBeCloseTo(pt(28) * 0.5, 2); // 缩小以适应
    expect(b.text[0]).toMatchObject({ list: 'bullet' });
    expect(b.text[1]).toMatchObject({ list: 'bullet', level: 1, runs: [{ text: '细节', size: expect.closeTo(pt(24) * 0.5, 2) }] });
  });
});

describe('导入：形状、线条、图片、组合', () => {
  it('预设形状对上我们的形状：填充、边框、圆角、里面的字；向左的箭头 = 向右的箭头转 180°', async () => {
    const shapes = [
      shape({ prst: 'roundRect', x: 0, y: 0, cx: 2 * EMU, cy: EMU, fill: '<a:solidFill><a:schemeClr val="accent1"/></a:solidFill>', ln: '<a:ln w="25400"><a:solidFill><a:srgbClr val="000000"/></a:solidFill></a:ln>', text: '开始' }),
      shape({ prst: 'leftArrow', x: 0, y: 0, cx: 2 * EMU, cy: EMU, fill: '<a:solidFill><a:srgbClr val="00FF00"/></a:solidFill>' }),
      shape({ prst: 'upArrow', x: 0, y: 0, cx: EMU, cy: 2 * EMU, fill: '<a:solidFill><a:srgbClr val="00FF00"/></a:solidFill>' }),
      shape({ prst: 'rect', x: 0, y: 0, cx: EMU, cy: EMU }), // 没有填充、边框、字：看不见，不导入
    ].join('');
    const [round, left, up, ...rest] = byKind(await objectsOf({ shapes }), 'shape');
    expect(rest).toEqual([]);
    expect(round).toMatchObject({ shape: 'round-rect', fill: '#4472c4', stroke: { color: '#000000' } });
    expect(round.stroke!.width).toBeCloseTo(25400 * k169);
    expect(round.radius).toBeCloseTo(EMU * k169 * 0.16667, 3);
    expect(round.text?.[0].runs[0].text).toBe('开始');
    expect(round.textStyle?.size).toBeCloseTo(pt(18), 2);
    expect(left).toMatchObject({ shape: 'arrow-right', rotation: 180 });
    // 向上的箭头：横着画、宽高对调，再转 -90°
    expect(up.rotation).toBe(-90);
    expect(up.w).toBeCloseTo(2 * EMU * k169);
    expect(up.h).toBeCloseTo(EMU * k169);
  });

  it('自定义形状：我们自己导出的认名字，其他的换成矩形并记进报告', async () => {
    const geom = '<a:custGeom><a:pathLst><a:path w="10" h="10"><a:moveTo><a:pt x="0" y="0"/></a:moveTo></a:path></a:pathLst></a:custGeom>';
    const fill = '<a:solidFill><a:srgbClr val="112233"/></a:solidFill>';
    const res = await importSlides([{ shapes: shape({ prst: '', geom, name: '五角星', x: 0, y: 0, cx: EMU, cy: EMU, fill }) + shape({ prst: '', geom, name: 'Freeform 7', x: 0, y: 0, cx: EMU, cy: EMU, fill }) }]);
    expect(byKind(res.doc.slides[0].objects!, 'shape').map((s) => s.shape)).toEqual(['star', 'rect']);
    expect(res.summary.approximated).toEqual([{ reason: '自定义形状（换成了矩形）', count: 1 }]);
  });

  it('线条：翻转决定方向，箭头在终点；折线连接线拉直', async () => {
    const line = `<p:cxnSp><p:nvCxnSpPr><p:cNvPr id="7" name="c"/><p:cNvCxnSpPr/><p:nvPr/></p:nvCxnSpPr>
<p:spPr><a:xfrm flipH="1"><a:off x="${EMU}" y="${EMU}"/><a:ext cx="${2 * EMU}" cy="${EMU}"/></a:xfrm><a:prstGeom prst="bentConnector3"/>
<a:ln w="12700"><a:solidFill><a:srgbClr val="FF0000"/></a:solidFill><a:prstDash val="dash"/><a:tailEnd type="triangle"/></a:ln></p:spPr></p:cxnSp>`;
    const res = await importSlides([{ shapes: line }]);
    const [l] = byKind(res.doc.slides[0].objects!, 'line') as LineObject[];
    expect(l.w).toBeCloseTo(Math.hypot(2, 1) * EMU * k169);
    expect(l.rotation).toBeCloseTo((Math.atan2(0.5, -1) * 180) / Math.PI, 1);
    expect(l).toMatchObject({ end: 'arrow', stroke: { color: '#ff0000', dash: 'dash' } });
    expect(l.start).toBeUndefined();
    expect(res.summary.approximated[0].reason).toContain('折线');
  });

  it('图片：裁剪、形状蒙版；EMF 图片跳过并记进报告', async () => {
    const pic = (rId: string, extra = '') => `<p:pic><p:nvPicPr><p:cNvPr id="8" name="p"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr>
<p:blipFill><a:blip r:embed="${rId}"/><a:srcRect l="25000" r="25000" b="50000"/><a:stretch/></p:blipFill>
<p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${EMU}" cy="${EMU}"/></a:xfrm><a:prstGeom prst="ellipse"/>${extra}</p:spPr></p:pic>`;
    const res = await importSlides(
      [{ shapes: pic('rIdImg') + pic('rIdEmf'), rels: { rIdImg: ['image', '../media/image1.png'], rIdEmf: ['image', '../media/image2.emf'] } }],
      { files: { 'ppt/media/image1.png': PNG_1PX, 'ppt/media/image2.emf': new Uint8Array(8) } },
    );
    const imgs = byKind(res.doc.slides[0].objects!, 'image') as ImageObject[];
    expect(imgs).toHaveLength(1);
    expect(imgs[0].src.startsWith('data:image/png;base64,')).toBe(true);
    expect(imgs[0]).toMatchObject({ mask: 'ellipse', crop: { x: 0.5, y: 0.25, zoom: 2 } });
    expect(res.summary.images).toBe(1);
    expect(res.summary.skipped).toEqual([{ reason: '矢量图元文件（EMF、WMF 图片）', count: 1 }]);
  });

  it('组合拆开放到页面上，成员仍是一个组合', async () => {
    const fill = '<a:solidFill><a:srgbClr val="333333"/></a:solidFill>';
    const group = `<p:grpSp><p:nvGrpSpPr><p:cNvPr id="9" name="g"/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${2 * EMU}" cy="${2 * EMU}"/><a:chOff x="0" y="0"/><a:chExt cx="${4 * EMU}" cy="${4 * EMU}"/></a:xfrm></p:grpSpPr>
${shape({ prst: 'rect', x: 0, y: 0, cx: 2 * EMU, cy: 2 * EMU, fill })}${shape({ prst: 'ellipse', x: 2 * EMU, y: 2 * EMU, cx: 2 * EMU, cy: 2 * EMU, fill })}</p:grpSp>`;
    const [a, b] = byKind(await objectsOf({ shapes: group }), 'shape') as ShapeObject[];
    expect(a.group).toBeTruthy();
    expect(a.group).toBe(b.group);
    expect(a.w).toBeCloseTo(EMU * k169);
    expect(b.x).toBeCloseTo(-5.6 + 1.5 * EMU * k169);
  });

  it('母版上的装饰进我们的母版，每一页都画出来；showMasterSp="0" 的页关掉母版（v1.17）', async () => {
    const logo = shape({ prst: 'rect', x: 0, y: 0, cx: EMU, cy: EMU, fill: '<a:solidFill><a:srgbClr val="FF8800"/></a:solidFill>' });
    const res = await importSlides([{ shapes: '' }, { shapes: '', attrs: 'showMasterSp="0"' }], { masterShapes: logo });
    expect(res.doc.master?.objects).toEqual([expect.objectContaining({ kind: 'shape', fill: '#ff8800' })]);
    expect(res.doc.slides[0].objects ?? []).toEqual([]);
    expect(res.doc.slides[0].hideMaster).toBeUndefined();
    expect(res.doc.slides[1].hideMaster).toBe(true);
    // 画出来的第一页垫着母版装饰（锁定），第二页没有
    expect(styledSlide(res.doc, res.doc.slides[0]).objects).toEqual([expect.objectContaining({ kind: 'shape', fill: '#ff8800', locked: true })]);
    expect(styledSlide(res.doc, res.doc.slides[1]).objects ?? []).toEqual([]);
  });
});

describe('导入：表格、图表、SmartArt', () => {
  const frame = (inner: string, uri: string) => `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="11" name="f"/><p:cNvGraphicFramePr/><p:nvPr/></p:nvGraphicFramePr>
<p:xfrm><a:off x="0" y="0"/><a:ext cx="${5 * EMU}" cy="${EMU}"/></p:xfrm><a:graphic><a:graphicData uri="${uri}">${inner}</a:graphicData></a:graphic></p:graphicFrame>`;

  it('表格：列宽比例、行高、单元格文字和底色、表头和隔行开关', async () => {
    const cell = (t: string, pr = '') => `<a:tc><a:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr sz="1400"/><a:t>${t}</a:t></a:r></a:p></a:txBody><a:tcPr>${pr}</a:tcPr></a:tc>`;
    const tbl = `<a:tbl><a:tblPr firstRow="1" bandRow="1"/><a:tblGrid><a:gridCol w="${2 * EMU}"/><a:gridCol w="${3 * EMU}"/></a:tblGrid>
<a:tr h="${EMU / 2}">${cell('项目')}${cell('金额')}</a:tr><a:tr h="${EMU / 2}">${cell('营收')}${cell('100', '<a:solidFill><a:srgbClr val="FF0000"/></a:solidFill>')}</a:tr></a:tbl>`;
    const [t] = byKind(await objectsOf({ shapes: frame(tbl, 'http://schemas.openxmlformats.org/drawingml/2006/table') }), 'table') as TableObject[];
    expect(t.cols).toEqual([0.4, 0.6]);
    expect(t.rows[0]).toBeCloseTo((EMU / 2) * k169);
    expect(t.cells[1][1]).toMatchObject({ text: [{ runs: [{ text: '100' }] }], fill: '#ff0000' });
    expect(t.design).toBeUndefined(); // 表头、隔行都开着 = 缺省
    expect(t.textStyle?.size).toBeCloseTo(pt(14), 2);
    expect(t.cells[0][0].text[0].runs[0].color).toBeUndefined(); // 颜色交给表格样式
  });

  it('图表：种类、分类、系列、标题、图例都从缓存的数据读出来', async () => {
    const pts = (vals: string[]) => `<c:ptCount val="${vals.length}"/>${vals.map((v, i) => `<c:pt idx="${i}"><c:v>${v}</c:v></c:pt>`).join('')}`;
    const ser = (name: string, vals: string[], i: number) => `<c:ser><c:idx val="${i}"/><c:tx><c:strRef><c:strCache>${pts([name])}</c:strCache></c:strRef></c:tx>
<c:cat><c:strRef><c:strCache>${pts(['2023', '2024', '2025'])}</c:strCache></c:strRef></c:cat><c:val><c:numRef><c:numCache><c:formatCode>General</c:formatCode>${pts(vals)}</c:numCache></c:numRef></c:val></c:ser>`;
    const chart = `<?xml version="1.0"?><c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><c:chart>
<c:title><c:tx><c:rich><a:bodyPr/><a:p><a:r><a:t>营收</a:t></a:r></a:p></c:rich></c:tx></c:title><c:plotArea><c:barChart><c:barDir val="col"/><c:grouping val="stacked"/>
${ser('华东', ['1', '2', '3'], 0)}${ser('华南', ['4', '', '6'], 1)}</c:barChart></c:plotArea><c:legend/></c:chart></c:chartSpace>`;
    const shapes = frame('<c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" r:id="rIdC"/>', 'http://schemas.openxmlformats.org/drawingml/2006/chart');
    const [c] = byKind(await objectsOf({ shapes, rels: { rIdC: ['chart', '../charts/chart1.xml'] } }, { files: { 'ppt/charts/chart1.xml': chart } }), 'chart') as ChartObject[];
    expect(c.chart).toBe('column');
    expect(c.data).toEqual({ categories: ['2023', '2024', '2025'], series: [{ name: '华东', values: [1, 2, 3] }, { name: '华南', values: [4, null, 6] }] });
    expect(c.options).toEqual({ title: '营收', stacked: true }); // 图例开着 = 缺省
  });

  it('SmartArt：节点文字和上下级 → 智能图示，版式按名字对上', async () => {
    const pt = (id: string, text?: string, type?: string) => `<dgm:pt modelId="${id}"${type ? ` type="${type}"` : ''}>${text ? `<dgm:t><a:bodyPr/><a:p><a:r><a:t>${text}</a:t></a:r></a:p></dgm:t>` : ''}</dgm:pt>`;
    const cxn = (src: string, dest: string, ord: number) => `<dgm:cxn modelId="c${dest}" srcId="${src}" destId="${dest}" srcOrd="${ord}"/>`;
    const data = `<?xml version="1.0"?><dgm:dataModel xmlns:dgm="http://schemas.openxmlformats.org/drawingml/2006/diagram" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
<dgm:ptLst>${pt('0', undefined, 'doc')}${pt('1', 'CEO')}${pt('2', 'CTO')}${pt('3', 'CFO')}${pt('9', undefined, 'parTrans')}</dgm:ptLst>
<dgm:cxnLst>${cxn('0', '1', 0)}${cxn('1', '3', 1)}${cxn('1', '2', 0)}</dgm:cxnLst></dgm:dataModel>`;
    const layout = '<?xml version="1.0"?><dgm:layoutDef xmlns:dgm="http://schemas.openxmlformats.org/drawingml/2006/diagram" uniqueId="urn:microsoft.com/office/officeart/2005/8/layout/hierarchy1"/>';
    const shapes = frame('<dgm:relIds xmlns:dgm="http://schemas.openxmlformats.org/drawingml/2006/diagram" r:dm="rIdD" r:lo="rIdL" r:qs="rIdQ" r:cs="rIdS"/>', 'http://schemas.openxmlformats.org/drawingml/2006/diagram');
    const [d] = byKind(
      await objectsOf({ shapes, rels: { rIdD: ['diagramData', '../diagrams/data1.xml'], rIdL: ['diagramLayout', '../diagrams/layout1.xml'] } }, { files: { 'ppt/diagrams/data1.xml': data, 'ppt/diagrams/layout1.xml': layout } }),
      'diagram',
    ) as DiagramObject[];
    expect(d.layout).toBe('hierarchy');
    expect(d.items).toEqual([{ text: 'CEO' }, { text: 'CTO', level: 1 }, { text: 'CFO', level: 1 }]);
  });
});

describe('导入：整份演示', () => {
  it('背景、深浅风格、转场、演讲备注、标题、主题色', async () => {
    const res = await importSlides([
      { shapes: '', notes: '第一句\n第二句' },
      {
        shapes: '',
        bg: '<p:bg><p:bgPr><a:solidFill><a:srgbClr val="1F1F1F"/></a:solidFill></p:bgPr></p:bg>',
        after: '<mc:AlternateContent><mc:Choice Requires="p159"><p:transition spd="slow" p14:dur="1500"><p159:morph option="byObject"/></p:transition></mc:Choice><mc:Fallback><p:transition spd="slow"><p:fade/></p:transition></mc:Fallback></mc:AlternateContent>',
      },
      {
        shapes: '',
        bg: '<p:bg><p:bgPr><a:gradFill><a:gsLst><a:gs pos="0"><a:srgbClr val="FFFFFF"/></a:gs><a:gs pos="100000"><a:srgbClr val="DDDDDD"/></a:gs></a:gsLst><a:lin ang="0"/></a:gradFill></p:bgPr></p:bg>',
        after: '<p:transition spd="med"><p:fade thruBlk="1"/></p:transition>',
      },
    ], { title: 'Q3 汇报' });
    const [a, b, c] = res.doc.slides;
    expect(res.doc.title).toBe('Q3 汇报');
    expect(res.doc.theme).toMatchObject({ accent: '#4472c4', look: 'studio' });
    expect(res.doc.aspect).toBeUndefined();
    expect(a).toMatchObject({ effect: 'blank', notes: '第一句\n第二句', background: { kind: 'color', color: '#ffffff', decor: false } });
    expect(a.transition).toEqual({ preset: 'crossfade', duration: 0.2 }); // 没有转场：直接切换
    expect(b).toMatchObject({ look: 'mono', background: { kind: 'color', color: '#1f1f1f' }, transition: { preset: 'morph', duration: 1.5 } });
    expect(c.background).toEqual({ kind: 'gradient', from: '#ffffff', to: '#dddddd', angle: 90, decor: false });
    expect(c.transition).toEqual({ preset: 'black', duration: 0.75 });
    expect(res.summary).toMatchObject({ slides: 3, notes: 1, skipped: [], approximated: [] });
  });

  it('4:3 的幻灯片：画面比例 4:3，内容等比放大；没有标题时用文件名', async () => {
    const res = await importPptx(buildPptx([{ shapes: textBox({ x: 0, y: 0, cx: 9144000, cy: EMU, text: 'Hi', rPr: 'sz="1800"' }) }], { size: [9144000, 6858000] }), '旧课件.pptx');
    expect(res.doc.aspect).toBe('4:3');
    expect(res.doc.title).toBe('旧课件');
    const [t] = byKind(res.doc.slides[0].objects!, 'text') as TextObject[];
    expect(t.style.size).toBeCloseTo(0.28, 2);
    expect(t.x).toBeCloseTo(0);
  });

  it('打不开的文件给出明白的提示', async () => {
    const ole = new Uint8Array(64);
    ole.set([0xd0, 0xcf, 0x11, 0xe0]);
    await expect(importPptx(ole, 'a.ppt')).rejects.toThrow(/另存为/);
    await expect(importPptx(new Uint8Array(100), 'a.pptx')).rejects.toBeInstanceOf(ImportError);
    await expect(importPptx(zip([{ path: 'word/document.xml', data: '<w/>' }]), 'a.pptx')).rejects.toThrow(/Word/);
  });
});
