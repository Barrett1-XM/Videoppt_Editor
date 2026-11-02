import { describe, expect, it } from 'vitest';
import { crc32, zip } from '../src/services/export/zip';
import { buildPdf } from '../src/services/export/pdf';

/** 按中央目录读回 ZIP：校验每个文件的 CRC 和本地头一致 */
function unzip(bytes: Uint8Array): Record<string, Uint8Array> {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const end = bytes.length - 22;
  expect(v.getUint32(end, true)).toBe(0x06054b50);
  const count = v.getUint16(end + 10, true);
  let p = v.getUint32(end + 16, true);
  const out: Record<string, Uint8Array> = {};
  for (let i = 0; i < count; i++) {
    expect(v.getUint32(p, true)).toBe(0x02014b50);
    const crc = v.getUint32(p + 16, true);
    const size = v.getUint32(p + 20, true);
    const nameLen = v.getUint16(p + 28, true);
    const local = v.getUint32(p + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nameLen));
    expect(v.getUint32(local, true)).toBe(0x04034b50);
    const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
    const data = bytes.subarray(start, start + size);
    expect(crc32(data), name).toBe(crc);
    out[name] = data;
    p += 46 + nameLen;
  }
  return out;
}

describe('ZIP 打包', () => {
  it('CRC32 和标准值一致', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
    expect(crc32(new Uint8Array())).toBe(0);
  });

  it('打包后能按目录读回原样内容，中文路径用 UTF-8', () => {
    const png = new Uint8Array([137, 80, 78, 71, 0, 255]);
    const bytes = zip([
      { path: '[Content_Types].xml', data: '<Types/>' },
      { path: 'ppt/media/图片1.png', data: png },
    ]);
    const files = unzip(bytes);
    expect(Object.keys(files)).toEqual(['[Content_Types].xml', 'ppt/media/图片1.png']);
    expect(new TextDecoder().decode(files['[Content_Types].xml'])).toBe('<Types/>');
    expect([...files['ppt/media/图片1.png']]).toEqual([...png]);
  });

  it('同样的内容打出同样的包；重复路径报错', () => {
    const a = zip([{ path: 'a.txt', data: 'x' }]);
    expect(zip([{ path: 'a.txt', data: 'x' }])).toEqual(a);
    expect(() => zip([{ path: 'a', data: '1' }, { path: 'a', data: '2' }])).toThrow();
  });
});

describe('PDF 写出', () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
  const page = (w: number, h: number) => ({ width: w, height: h, images: [{ jpeg, pxW: 2, pxH: 1, x: 0, y: 0, w, h }] });

  it('结构完整：页数、交叉引用表的位置都对得上', () => {
    const bytes = buildPdf([page(960, 540), page(595.28, 841.89)], { title: '答辩 PPT', creator: '测试' });
    const text = new TextDecoder('latin1').decode(bytes);
    expect(text.startsWith('%PDF-1.4\n')).toBe(true);
    expect(text.trimEnd().endsWith('%%EOF')).toBe(true);
    expect(text).toContain('/Count 2');
    expect(text).toContain('/MediaBox [0 0 960 540]');
    expect(text).toContain('/MediaBox [0 0 595.28 841.89]');

    const xref = Number(/startxref\n(\d+)/.exec(text)![1]);
    expect(text.slice(xref, xref + 4)).toBe('xref');
    const rows = text.slice(xref).split('\n').slice(2).filter((r) => / n $/.test(r));
    rows.forEach((r, i) => {
      const at = Number(r.slice(0, 10));
      expect(text.slice(at, at + `${i + 1} 0 obj`.length)).toBe(`${i + 1} 0 obj`);
    });
  });

  it('图片按原样嵌入；中文标题写成 UTF-16', () => {
    const text = new TextDecoder('latin1').decode(buildPdf([page(100, 50)], { title: '答辩' }));
    expect(text).toContain('/Filter /DCTDecode /Length 4');
    expect(text).toContain('/Title <FEFF7B548FA9>');
    // 图片放在左上角原点、铺满页面：PDF 坐标换成左下角原点
    expect(text).toContain('q 100 0 0 50 0 0 cm /Im1 Do Q');
  });

  it('没有页面时报错', () => {
    expect(() => buildPdf([])).toThrow();
  });
});
