import { describe, expect, it } from 'vitest';
import { jsonForScript, parseUnicodeRange, scriptSafe, usedCharacters, weightMatches } from '../src/services/export/showFile';
import { TemplateCatalog, presentationFromTemplate } from '../src/core/templates';

describe('离线放映文件', () => {
  it('解析 unicode-range：单个码点、区间、通配符', () => {
    expect(parseUnicodeRange('U+4E00-9FFF, U+0025, U+30??')).toEqual([[0x4e00, 0x9fff], [0x25, 0x25], [0x3000, 0x30ff]]);
    expect(parseUnicodeRange('')).toEqual([]);
  });

  it('字重：数字、关键字、可变字体的区间', () => {
    const used = new Set([400, 700]);
    expect(weightMatches('400', used)).toBe(true);
    expect(weightMatches('bold', used)).toBe(true);
    expect(weightMatches('300', used)).toBe(false);
    expect(weightMatches('100 500', used)).toBe(true);
    expect(weightMatches('800 900', used)).toBe(false);
  });

  it('JSON 放进 <script> 不会提前结束标签，读回来内容不变', () => {
    const data = { title: '</script><script>alert(1)</script>', note: '<!-- x -->' };
    const text = jsonForScript(data);
    expect(text).not.toMatch(/<\/script/i);
    expect(text).not.toContain('<!--');
    expect(JSON.parse(text)).toEqual(data);
  });

  it('内联脚本里的 </script 和 <!-- 改写后在字符串、正则里含义不变', () => {
    const js = 'const a = "</script>"; const b = /<!--/; const c = `</SCRIPT>`;';
    const safe = scriptSafe(js);
    expect(safe).not.toMatch(/<\/script|<!--/i);
    const run = new Function(`${safe}; return [a, b.test('<!--'), c];`) as () => unknown[];
    expect(run()).toEqual(['</script>', true, '</SCRIPT>']);
  });

  it('用到的字：文档里的文字加上效果固定会画的数字，不含图片数据', () => {
    const tpl = TemplateCatalog.list()[0];
    const doc = presentationFromTemplate(tpl);
    doc.title = '路演';
    const chars = usedCharacters(doc);
    expect(chars.has('路'.codePointAt(0)!)).toBe(true);
    expect(chars.has('9'.codePointAt(0)!)).toBe(true);
  });
});
