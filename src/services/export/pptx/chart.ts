import type { ChartObject } from '../../../core/model/types';
import {
  CHART_TEXT_SIZE, canStack, decimalsOf, isCartesian, resolveChartOptions, seriesColors, sliceColors, tint,
} from '../../../core/objects';
import { resolveFont, resolveTextStyle } from '../../../core/objects/text';
import { zip } from '../zip';
import type { SlideContext } from './context';
import { boundsOf, nonVisual, type Shape } from './objects';
import { typeface } from './text';
import { NS, REL, XML_HEAD, angle, emu, esc, fontSize, frame, solidFill } from './xml';

/**
 * 图表 → PowerPoint 的原生图表，带一份嵌入的 Excel 数据：在 PowerPoint 里右键"编辑数据"就能改数字，
 * 图表跟着变。种类、堆叠、平滑、图例、数据标签、网格线、单位、各系列颜色都按画面上的设置写出。
 */

/** 折线的线宽是字号的这么多倍，和画面一致 */
const LINE_WIDTH = 0.16;

const COL = (i: number) => String.fromCharCode(65 + i); // 0 → A；系列最多 8 个，到 I 列为止

export async function chartXml(o: ChartObject, ctx: SlideContext): Promise<Shape> {
  const index = ctx.charts.length + 1;
  const path = `ppt/charts/chart${index}.xml`;
  ctx.charts.push({ path, xml: chartSpace(o, ctx), workbook: workbook(o) });
  const rId = ctx.rels.add(REL.chart, `../charts/chart${index}.xml`);
  const box = { x: o.x, y: o.y, w: o.w, h: o.h, rotation: o.rotation ?? 0 };
  const f = frame(box, ctx.page);
  const rot = box.rotation ? ` rot="${angle(box.rotation)}"` : '';
  const xml = `<p:graphicFrame><p:nvGraphicFramePr>${nonVisual(o, ctx)}<p:cNvGraphicFramePr/><p:nvPr/></p:nvGraphicFramePr>`
    + `<p:xfrm${rot}><a:off x="${f.x}" y="${f.y}"/><a:ext cx="${f.cx}" cy="${f.cy}"/></p:xfrm>`
    + `<a:graphic><a:graphicData uri="${NS.c}"><c:chart xmlns:c="${NS.c}" r:id="${rId}"/></a:graphicData></a:graphic></p:graphicFrame>`;
  return { xml, bounds: boundsOf(box, ctx.page) };
}

/** 图表部件 ppt/charts/chartN.xml 的关系：只有嵌入的工作簿 */
export const chartRels = (index: number) =>
  `${XML_HEAD}<Relationships xmlns="${NS.rels}"><Relationship Id="rId1" Type="${REL.package}" Target="../embeddings/Microsoft_Excel_Worksheet${index}.xlsx"/></Relationships>`;

// ---------- 图表 XML ----------

function chartSpace(o: ChartObject, ctx: SlideContext): string {
  const opts = resolveChartOptions(o);
  const opacity = o.opacity ?? 1;
  const ink = ctx.resolve('body');
  const bg = ctx.resolve('background');
  const muted = ctx.resolve('muted');
  const size = o.textSize ?? CHART_TEXT_SIZE;
  const font = typeface(resolveFont(resolveTextStyle({ size }, 'box'), ctx.look).def);
  const decimals = decimalsOf(o.data);
  const unit = opts.unit ?? '';
  const fmt = `#,##0${decimals ? '.' + '0'.repeat(decimals) : ''}${unit ? `"${unit.replace(/"/g, '')}"` : ''}`;
  const text = (sz: number, css: string, bold = false) =>
    `<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="${fontSize(sz)}" b="${bold ? 1 : 0}">${solidFill(css, opacity)}`
    + `<a:latin typeface="${esc(font)}"/><a:ea typeface="${esc(font)}"/></a:defRPr></a:pPr><a:endParaRPr lang="zh-CN"/></a:p></c:txPr>`;
  const noLine = '<c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr>';

  const n = o.data.categories.length;
  const cats = `<c:cat><c:strRef><c:f>Sheet1!$A$2:$A$${n + 1}</c:f><c:strCache><c:ptCount val="${n}"/>`
    + o.data.categories.map((c, i) => `<c:pt idx="${i}"><c:v>${esc(c)}</c:v></c:pt>`).join('') + '</c:strCache></c:strRef></c:cat>';
  const vals = (s: number) => `<c:val><c:numRef><c:f>Sheet1!$${COL(s + 1)}$2:$${COL(s + 1)}$${n + 1}</c:f><c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="${n}"/>`
    + o.data.series[s].values.map((v, i) => (v === null ? '' : `<c:pt idx="${i}"><c:v>${v}</c:v></c:pt>`)).join('') + '</c:numCache></c:numRef></c:val>';
  const name = (s: number) => `<c:tx><c:strRef><c:f>Sheet1!$${COL(s + 1)}$1</c:f><c:strCache><c:ptCount val="1"/><c:pt idx="0"><c:v>${esc(o.data.series[s].name)}</c:v></c:pt></c:strCache></c:strRef></c:tx>`;
  const labels = opts.labels
    ? `<c:dLbls><c:numFmt formatCode="${esc(fmt)}" sourceLinked="0"/>${noLine}${text(size * 0.9, isCartesian(o.chart) ? ink : '#ffffff')}`
      + '<c:showLegendKey val="0"/><c:showVal val="1"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="0"/><c:showBubbleSize val="0"/></c:dLbls>'
    : '';
  const seriesColor = seriesColors(o, ctx.resolve);
  const stacked = opts.stacked && canStack(o.chart);

  let plot: string;
  if (!isCartesian(o.chart)) {
    // 饼图、环形图：第一个系列，按分类上色，块之间用背景色描一圈
    const slices = sliceColors(o, ctx.resolve);
    const pts = slices.map((c, i) => `<c:dPt><c:idx val="${i}"/><c:bubble3D val="0"/><c:spPr>${solidFill(c, opacity)}<a:ln w="12700">${solidFill(bg, opacity)}</a:ln></c:spPr></c:dPt>`).join('');
    const ser = o.data.series.length ? `<c:ser><c:idx val="0"/><c:order val="0"/>${name(0)}${pts}${cats}${vals(0)}</c:ser>` : '';
    plot = o.chart === 'pie'
      ? `<c:pieChart><c:varyColors val="1"/>${ser}${labels}<c:firstSliceAng val="0"/></c:pieChart>`
      : `<c:doughnutChart><c:varyColors val="1"/>${ser}${labels}<c:firstSliceAng val="0"/><c:holeSize val="58"/></c:doughnutChart>`;
  } else {
    const horizontal = o.chart === 'bar';
    const axIds = '<c:axId val="500000001"/><c:axId val="500000002"/>';
    const series = o.data.series.map((_, s) => {
      const c = seriesColor[s];
      const head = `<c:idx val="${s}"/><c:order val="${s}"/>${name(s)}`;
      switch (o.chart) {
        case 'line':
          return `<c:ser>${head}<c:spPr><a:ln w="${emu(size * LINE_WIDTH)}" cap="rnd">${solidFill(c, opacity)}<a:round/></a:ln></c:spPr>`
            + `<c:marker><c:symbol val="circle"/><c:size val="6"/><c:spPr>${solidFill(c, opacity)}<a:ln>${solidFill(bg, opacity)}</a:ln></c:spPr></c:marker>`
            + `${cats}${vals(s)}<c:smooth val="${opts.smooth ? 1 : 0}"/></c:ser>`;
        case 'area':
          return `<c:ser>${head}<c:spPr>${solidFill(tint(c, stacked ? 0.75 : 0.45, bg), opacity)}<a:ln w="25400">${solidFill(c, opacity)}</a:ln></c:spPr>${cats}${vals(s)}</c:ser>`;
        default:
          return `<c:ser>${head}<c:spPr>${solidFill(c, opacity)}</c:spPr><c:invertIfNegative val="0"/>${cats}${vals(s)}</c:ser>`;
      }
    }).join('');
    const grouping = stacked ? 'stacked' : o.chart === 'line' || o.chart === 'area' ? 'standard' : 'clustered';
    const group = o.chart === 'line'
      ? `<c:lineChart><c:grouping val="standard"/><c:varyColors val="0"/>${series}${labels}<c:marker val="1"/>${axIds}</c:lineChart>`
      : o.chart === 'area'
        ? `<c:areaChart><c:grouping val="${grouping}"/><c:varyColors val="0"/>${series}${labels}${axIds}</c:areaChart>`
        : `<c:barChart><c:barDir val="${horizontal ? 'bar' : 'col'}"/><c:grouping val="${grouping}"/><c:varyColors val="0"/>${series}${labels}`
          + `<c:gapWidth val="${o.data.series.length > 1 ? 60 : 80}"/>${stacked ? '<c:overlap val="100"/>' : ''}${axIds}</c:barChart>`;
    const axisLine = `<c:spPr><a:noFill/><a:ln w="9525">${solidFill(tint(ink, 0.4, bg), opacity)}</a:ln></c:spPr>`;
    const grid = opts.grid ? `<c:majorGridlines><c:spPr><a:ln w="9525">${solidFill(tint(ink, 0.14, bg), opacity)}</a:ln></c:spPr></c:majorGridlines>` : '';
    // 条形图：第一个分类在最上面（和画面一样），数值轴放到底下
    const catAx = `<c:catAx><c:axId val="500000001"/><c:scaling><c:orientation val="${horizontal ? 'maxMin' : 'minMax'}"/></c:scaling><c:delete val="0"/>`
      + `<c:axPos val="${horizontal ? 'l' : 'b'}"/><c:numFmt formatCode="General" sourceLinked="1"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/>`
      + `<c:tickLblPos val="low"/>${axisLine}${text(size, muted)}<c:crossAx val="500000002"/><c:crosses val="autoZero"/>`
      + `<c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="0"/></c:catAx>`;
    const valAx = `<c:valAx><c:axId val="500000002"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/>`
      + `<c:axPos val="${horizontal ? 'b' : 'l'}"/>${grid}<c:numFmt formatCode="${esc(fmt)}" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/>`
      + `<c:tickLblPos val="nextTo"/>${noLine}${text(size, muted)}<c:crossAx val="500000001"/><c:crosses val="${horizontal ? 'max' : 'autoZero'}"/>`
      + `<c:crossBetween val="${o.chart === 'area' ? 'midCat' : 'between'}"/></c:valAx>`;
    plot = group + catAx + valAx;
  }

  const title = opts.title?.trim()
    ? `<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="${fontSize(size * 1.25)}" b="1"/></a:pPr>`
      + `<a:r><a:rPr lang="zh-CN" sz="${fontSize(size * 1.25)}" b="1">${solidFill(ctx.resolve('heading'), opacity)}<a:latin typeface="${esc(font)}"/><a:ea typeface="${esc(font)}"/></a:rPr>`
      + `<a:t>${esc(opts.title.trim())}</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title><c:autoTitleDeleted val="0"/>`
    : '<c:autoTitleDeleted val="1"/>';
  const legend = opts.legend && (o.data.series.length > 1 || !isCartesian(o.chart))
    ? `<c:legend><c:legendPos val="${isCartesian(o.chart) ? 't' : 'r'}"/><c:overlay val="0"/>${text(size, ink)}</c:legend>`
    : '';

  return `${XML_HEAD}<c:chartSpace xmlns:c="${NS.c}" xmlns:a="${NS.a}" xmlns:r="${NS.r}">`
    + '<c:date1904 val="0"/><c:lang val="zh-CN"/><c:roundedCorners val="0"/>'
    + `<c:chart>${title}<c:plotArea><c:layout/>${plot}${noLine}</c:plotArea>${legend}<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart>`
    + `${noLine}${text(size, ink)}<c:externalData r:id="rId1"><c:autoUpdate val="0"/></c:externalData></c:chartSpace>`;
}

// ---------- 嵌入的工作簿 ----------

const SHEET = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';

/** 最小的 .xlsx：A 列是分类，B 列起每列一个系列，第一行是系列名 */
export function workbook(o: Pick<ChartObject, 'data'>): Uint8Array {
  const str = (ref: string, s: string) => `<c r="${ref}" t="inlineStr"><is><t>${esc(s)}</t></is></c>`;
  const header = `<row r="1">${str('A1', '')}${o.data.series.map((s, i) => str(`${COL(i + 1)}1`, s.name)).join('')}</row>`;
  const rows = o.data.categories.map((c, r) => {
    const cells = o.data.series.map((s, i) => {
      const v = s.values[r];
      return v === null ? '' : `<c r="${COL(i + 1)}${r + 2}"><v>${v}</v></c>`;
    }).join('');
    return `<row r="${r + 2}">${str(`A${r + 2}`, c)}${cells}</row>`;
  }).join('');
  const types = `${XML_HEAD}<Types xmlns="${NS.types}"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>`
    + '<Default Extension="xml" ContentType="application/xml"/>'
    + '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
    + '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
    + '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>';
  const rootRels = `${XML_HEAD}<Relationships xmlns="${NS.rels}"><Relationship Id="rId1" Type="${REL.officeDocument}" Target="xl/workbook.xml"/></Relationships>`;
  const book = `${XML_HEAD}<workbook xmlns="${SHEET}" xmlns:r="${NS.r}"><sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>`;
  const bookRels = `${XML_HEAD}<Relationships xmlns="${NS.rels}">`
    + '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>'
    + '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>';
  const styles = `${XML_HEAD}<styleSheet xmlns="${SHEET}"><fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts>`
    + '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>'
    + '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
    + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
    + '<cellXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/></cellXfs>'
    + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
  const sheet = `${XML_HEAD}<worksheet xmlns="${SHEET}"><sheetData>${header}${rows}</sheetData></worksheet>`;
  return zip([
    { path: '[Content_Types].xml', data: types },
    { path: '_rels/.rels', data: rootRels },
    { path: 'xl/workbook.xml', data: book },
    { path: 'xl/_rels/workbook.xml.rels', data: bookRels },
    { path: 'xl/styles.xml', data: styles },
    { path: 'xl/worksheets/sheet1.xml', data: sheet },
  ]);
}
