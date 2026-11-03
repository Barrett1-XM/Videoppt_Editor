/**
 * 读 ZIP（.pptx 就是一个 ZIP）。按中央目录找到每个文件；压缩的（deflate）用浏览器自带的
 * DecompressionStream 解开，不需要第三方库。Node 18+ 也有它，单元测试照样能跑。
 */

export class ZipError extends Error {}

const SIG_END = 0x06054b50;
const SIG_CENTRAL = 0x02014b50;
const SIG_LOCAL = 0x04034b50;
/** 中央目录结尾记录最短 22 字节，后面最多跟 65535 字节的注释 */
const END_MIN = 22;
const COMMENT_MAX = 0xffff;

export interface ZipEntryInfo {
  name: string;
  method: number;
  compressedSize: number;
  size: number;
  offset: number;
}

/** 列出包里的文件（不解压） */
export function listZip(bytes: Uint8Array): ZipEntryInfo[] {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = -1;
  for (let p = bytes.length - END_MIN; p >= Math.max(0, bytes.length - END_MIN - COMMENT_MAX); p--) {
    if (v.getUint32(p, true) === SIG_END) { end = p; break; }
  }
  if (end < 0) throw new ZipError('不是有效的 ZIP 文件');
  const count = v.getUint16(end + 10, true);
  let p = v.getUint32(end + 16, true);
  const out: ZipEntryInfo[] = [];
  const decoder = new TextDecoder();
  for (let i = 0; i < count; i++) {
    if (p + 46 > bytes.length || v.getUint32(p, true) !== SIG_CENTRAL) throw new ZipError('ZIP 目录损坏');
    const method = v.getUint16(p + 10, true);
    const compressedSize = v.getUint32(p + 20, true);
    const size = v.getUint32(p + 24, true);
    const nameLen = v.getUint16(p + 28, true);
    const extraLen = v.getUint16(p + 30, true);
    const commentLen = v.getUint16(p + 32, true);
    const offset = v.getUint32(p + 42, true);
    const name = decoder.decode(bytes.subarray(p + 46, p + 46 + nameLen));
    out.push({ name, method, compressedSize, size, offset });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** 解出一个文件的内容 */
export async function readEntry(bytes: Uint8Array, e: ZipEntryInfo): Promise<Uint8Array> {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (v.getUint32(e.offset, true) !== SIG_LOCAL) throw new ZipError(`ZIP 里 ${e.name} 的位置不对`);
  const start = e.offset + 30 + v.getUint16(e.offset + 26, true) + v.getUint16(e.offset + 28, true);
  const raw = bytes.subarray(start, start + e.compressedSize);
  if (e.method === 0) return raw;
  if (e.method === 8) return inflateRaw(raw);
  throw new ZipError(`不支持的压缩方式（${e.method}）：${e.name}`);
}

/** 整个包按"路径 → 内容"读出来；目录项跳过 */
export async function unzip(bytes: Uint8Array): Promise<Map<string, Uint8Array>> {
  const files = new Map<string, Uint8Array>();
  for (const e of listZip(bytes)) {
    if (e.name.endsWith('/')) continue;
    files.set(e.name, await readEntry(bytes, e));
  }
  return files;
}
