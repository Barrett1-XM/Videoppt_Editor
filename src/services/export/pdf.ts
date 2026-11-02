/**
 * 最小的 PDF 写出：每页放几张 JPEG 图片（画面在浏览器里渲染好，PDF 只负责排版和打包）。
 * 图片按原样嵌入（DCTDecode），不重新压缩。纯函数，不依赖浏览器。
 *
 * 坐标用 PDF 的点（1/72 英寸），原点在页面左上角（写出时换成 PDF 的左下角原点）。
 */

export interface PdfImage {
  /** JPEG 文件内容 */
  jpeg: Uint8Array;
  /** 图片的像素尺寸 */
  pxW: number;
  pxH: number;
  /** 放在页面上的位置和大小（点，原点左上） */
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PdfPage {
  width: number;
  height: number;
  images: PdfImage[];
}

export interface PdfInfo {
  title?: string;
  /** 生成软件的名字（写进文档属性） */
  creator?: string;
}

const encoder = new TextEncoder();

/** 文档属性里的文字：UTF-16BE 十六进制，带 BOM，中文标题在阅读器里显示正常 */
function pdfText(s: string): string {
  let hex = 'FEFF';
  for (let i = 0; i < s.length; i++) hex += s.charCodeAt(i).toString(16).padStart(4, '0').toUpperCase();
  return `<${hex}>`;
}

/** 数字写成最多 3 位小数，去掉多余的 0 */
const num = (v: number) => String(Math.round(v * 1000) / 1000);

export function buildPdf(pages: readonly PdfPage[], info: PdfInfo = {}): Uint8Array {
  if (!pages.length) throw new Error('PDF 至少要有一页');
  const chunks: Uint8Array[] = [];
  let length = 0;
  const offsets: number[] = [];
  const write = (part: string | Uint8Array) => {
    const bytes = typeof part === 'string' ? encoder.encode(part) : part;
    chunks.push(bytes);
    length += bytes.length;
  };
  /** 写一个对象：记下它在文件里的位置（交叉引用表要用） */
  const object = (id: number, body: string, stream?: Uint8Array) => {
    offsets[id] = length;
    write(`${id} 0 obj\n${body}\n`);
    if (stream) {
      write('stream\n');
      write(stream);
      write('\nendstream\n');
    }
    write('endobj\n');
  };

  // 对象编号：1 目录、2 页面树、3 文档属性，之后每页 = 页面 + 内容流 + 各张图片
  const CATALOG = 1, PAGES = 2, INFO = 3;
  let next = 4;
  const layout = pages.map((p) => {
    const page = next++;
    const content = next++;
    const images = p.images.map(() => next++);
    return { page, content, images };
  });

  write('%PDF-1.4\n');
  write(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a])); // 二进制标记行，告诉传输工具这是二进制文件
  object(CATALOG, `<< /Type /Catalog /Pages ${PAGES} 0 R >>`);
  object(PAGES, `<< /Type /Pages /Kids [${layout.map((l) => `${l.page} 0 R`).join(' ')}] /Count ${pages.length} >>`);
  const props: string[] = [];
  if (info.title) props.push(`/Title ${pdfText(info.title)}`);
  if (info.creator) props.push(`/Creator ${pdfText(info.creator)}`, `/Producer ${pdfText(info.creator)}`);
  object(INFO, `<< ${props.join(' ')} >>`);

  pages.forEach((p, i) => {
    const ids = layout[i];
    const xobjects = ids.images.map((id, k) => `/Im${k + 1} ${id} 0 R`).join(' ');
    object(ids.page, `<< /Type /Page /Parent ${PAGES} 0 R /MediaBox [0 0 ${num(p.width)} ${num(p.height)}] `
      + `/Resources << /XObject << ${xobjects} >> >> /Contents ${ids.content} 0 R >>`);
    // 每张图：平移到左下角、缩放到显示大小，再画（图片空间是 1×1）
    const ops = p.images.map((im, k) =>
      `q ${num(im.w)} 0 0 ${num(im.h)} ${num(im.x)} ${num(p.height - im.y - im.h)} cm /Im${k + 1} Do Q`).join('\n');
    const content = encoder.encode(ops);
    object(ids.content, `<< /Length ${content.length} >>`, content);
    p.images.forEach((im, k) => {
      object(ids.images[k], `<< /Type /XObject /Subtype /Image /Width ${im.pxW} /Height ${im.pxH} `
        + `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${im.jpeg.length} >>`, im.jpeg);
    });
  });

  const xref = length;
  const count = next;
  let table = `xref\n0 ${count}\n0000000000 65535 f \n`;
  for (let id = 1; id < count; id++) table += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
  write(table);
  write(`trailer\n<< /Size ${count} /Root ${CATALOG} 0 R /Info ${INFO} 0 R >>\nstartxref\n${xref}\n%%EOF\n`);

  const out = new Uint8Array(length);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}
