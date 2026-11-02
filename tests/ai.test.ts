import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AiOutputError, aiPages, aiReady, aiVariants, chatEndpoint, chartFromText, cleanRewrite, deckPrompt, draftProgress, extractJson,
  normalizeAiSettings, notesPrompt, parseChartDraft, parseDeckDraft, pickTemplate, presentationFromDraft, rewritePrompt, slideText, suggestChartType,
} from '../src/core/ai';
import { EffectCatalog } from '../src/core/effects/catalog';
import { createPresentation, createSlide } from '../src/core/model/factory';
import { normalizePresentation } from '../src/core/model/validate';
import { createChart, createText } from '../src/core/objects';
import { SseParser } from '../src/services/ai/sse';
import { AiRequestError, chat } from '../src/services/ai/client';

describe('AI：解析回答里的 JSON', () => {
  it('容忍代码块、前后的说明、结尾多余的逗号和中文引号', () => {
    expect(extractJson('好的，结果如下：\n```json\n{"a": [1, 2,],}\n```\n希望有帮助')).toEqual({ a: [1, 2] });
    expect(extractJson('{“a”: 1}')).toEqual({ a: 1 });
    expect(extractJson('[{"x":1}]')).toEqual([{ x: 1 }]);
  });

  it('取不出来时给出中文说明', () => {
    expect(() => extractJson('抱歉，我不能回答')).toThrow(AiOutputError);
    expect(() => extractJson('{"slides": [')).toThrow(/不完整/);
  });
});

describe('AI：可用的页面', () => {
  it('不给 AI 空白页、全屏大图、3D 产品，也不给离不开图片的版式', () => {
    const types = aiPages().map((m) => m.type);
    for (const t of ['blank', 'photo', 'product']) expect(types).not.toContain(t);
    expect(types).toContain('bullets');
    expect(aiVariants(EffectCatalog.require('headline'))).toEqual(['sweep', 'mask']);
    expect(aiVariants(EffectCatalog.require('bullets'))).toHaveLength(4);
  });

  it('提示词里列出页面、字段、版式和模板，并限制页数', () => {
    const p = deckPrompt({ topic: '智能手表发布会', pages: 99, notes: true });
    const system = p.messages[0].content;
    expect(system).toContain('bullets：要点');
    expect(system).toContain('items: 列表，2～5 条');
    expect(system).toContain('launch-flagship');
    expect(p.messages[1].content).toContain('20 页');
    expect(p.options.json).toBe(true);
  });
});

describe('AI：一句话生成整套演示', () => {
  const answer = JSON.stringify({
    title: '智能手表发布会',
    templateId: 'launch-studio',
    slides: [
      { type: 'headline', variant: 'product', props: { kicker: '新品', title: '时间，重新定义', image: 'https://evil.example/x.png' }, notes: '大家好' },
      { type: 'bullets', variant: 'rows', props: { title: '三大亮点', items: [{ head: '14 天续航', desc: '一次充电用两周' }, { head: '血压监测', desc: '随时了解身体' }, { head: '1.9 克', desc: '轻' }, { head: 'a' }, { head: 'b' }, { head: 'c' }] } },
      { type: 'nope', props: {} },
      { type: 'photo', props: { title: '大图' } },
      'garbage',
      { type: 'number', props: { value: '14', unit: '天', caption: '超长续航' } },
    ],
  });

  it('不认识的页面、不给 AI 的页面、坏数据都跳过；离不开图片的版式回到默认；图片网址丢掉', () => {
    const draft = parseDeckDraft(answer);
    expect(draft.slides.map((s) => s.type)).toEqual(['headline', 'bullets', 'number']);
    expect(draft.slides[0].variant).toBeUndefined();
    expect(draft.slides[0].props.image).toBeUndefined();
    expect(draft.slides[1].variant).toBe('rows');
    expect(draft.slides[0].notes).toBe('大家好');
  });

  it('变成演示：用模板的主题和配乐，内容按页面规则修正，能通过文件校验', () => {
    const doc = presentationFromDraft(parseDeckDraft(answer), {}, '#123456');
    expect(doc.templateId).toBe('launch-studio');
    expect(doc.title).toBe('智能手表发布会');
    expect(doc.slides).toHaveLength(3);
    expect(doc.slides[1].props.items).toHaveLength(5);
    expect(doc.slides[2].props.value).toBe(14);
    expect(doc.slides[0].props.image).toBe('');
    expect(doc.slides[0].notes).toBe('大家好');
    expect(() => normalizePresentation(structuredClone(doc))).not.toThrow();
  });

  it('选模板：用户指定的优先；AI 挑的要在用户选的场景里，否则用场景里的第一套', () => {
    expect(pickTemplate({ templateId: 'launch-studio' }, { templateId: 'pitch-lean' })?.id).toBe('pitch-lean');
    expect(pickTemplate({ templateId: 'launch-studio' }, {})?.id).toBe('launch-studio');
    expect(pickTemplate({ templateId: 'launch-studio' }, { category: 'pitch' })?.category).toBe('pitch');
    expect(pickTemplate({ templateId: 'nope' }, {})?.category).toBe('launch');
  });

  it('一页能用的都没有时报错', () => {
    expect(() => parseDeckDraft('{"slides":[{"type":"nope"}]}')).toThrow(AiOutputError);
  });

  it('流式进度：数已经写出来的页', () => {
    expect(draftProgress('{"slides":[{"type":"title","props":{}},{"type" : "bul')).toBe(2);
  });
});

describe('AI：改写和讲稿', () => {
  it('去掉引号、前缀和代码块', () => {
    expect(cleanRewrite('改写后：“快，不止一点”')).toBe('快，不止一点');
    expect(cleanRewrite('```\n第一行\n第二行\n```')).toBe('第一行\n第二行');
    expect(cleanRewrite('  简单  ')).toBe('简单');
  });

  it('改写的提示词带上语境', () => {
    const p = rewritePrompt('续航很长', 'punchy', { deckTitle: '手表发布会', where: '要点 · 描述' });
    expect(p.messages[1].content).toContain('手表发布会');
    expect(p.messages[0].content).toContain('冲击力');
  });

  it('讲稿：把页面字段、列表和自己插入的文字、图表都写给 AI，并带上前后页', () => {
    const slide = createSlide('bullets', { title: '三大亮点', items: [{ head: '续航', desc: '14 天' }, { head: '轻', desc: '1.9 克' }] });
    const chart = createChart('column');
    slide.objects = [createText('body'), chart];
    const text = slideText(slide);
    expect(text).toContain('标题：三大亮点');
    expect(text).toContain('要点 1：续航 · 14 天');
    expect(text).toContain('图表：2023/2024');
    const doc = createPresentation({ title: '发布会', slides: [createSlide('title', { title: '开场' }), slide] });
    const p = notesPrompt(doc, 1, 30);
    expect(p.messages[1].content).toContain('上一页：第 1 页');
    expect(p.messages[1].content).toContain('这是最后一页');
    expect(p.messages[0].content).toContain('约 120 字');
  });
});

describe('AI：数字变图表', () => {
  it('规则识别句子：去掉共有的指标名当系列名，统一的单位提出来，时间序列推荐折线图', () => {
    const d = chartFromText('2022年营收120万，2023年营收260万，2024年营收540万，2025年营收980万')!;
    expect(d.data.categories).toEqual(['2022年', '2023年', '2024年', '2025年']);
    expect(d.data.series).toEqual([{ name: '营收', values: [120, 260, 540, 980] }]);
    expect(d.unit).toBe('万');
    expect(d.chart).toBe('line');
  });

  it('"为、达到"这类连接词不进标签；占比推荐环形图', () => {
    const d = chartFromText('线上直营占 46%；渠道分销为 27%；企业客户 19%；其他 8%')!;
    expect(d.data.categories).toEqual(['线上直营占', '渠道分销', '企业客户', '其他']);
    expect(d.unit).toBe('%');
    expect(d.chart).toBe('donut');
  });

  it('Excel 粘贴的表格：有表头用表头，没有表头补系列名', () => {
    const withHead = chartFromText('\t收入\t利润\n2023\t120\t40\n2024\t260\t90')!;
    expect(withHead.data.series.map((s) => s.name)).toEqual(['收入', '利润']);
    expect(withHead.data.categories).toEqual(['2023', '2024']);
    const noHead = chartFromText('北京\t30\n上海\t45\n深圳\t25')!;
    expect(noHead.data.series[0].values).toEqual([30, 45, 25]);
  });

  it('只有一个数或没有数时认不出', () => {
    expect(chartFromText('我们去年增长很快，达到了 32%')).toBeUndefined();
    expect(chartFromText('没有数字')).toBeUndefined();
  });

  it('推荐图表类型：分类多或名字长用条形图', () => {
    const many = { categories: Array.from({ length: 9 }, (_, i) => `城市${i}`), series: [{ name: '', values: Array(9).fill(1) }] };
    expect(suggestChartType(many, '')).toBe('bar');
    expect(suggestChartType({ categories: ['A', 'B'], series: [{ name: '', values: [1, 2] }] }, '')).toBe('column');
  });

  it('解析 AI 整理的数据：类型不认识时按数据推荐；AI 说没有数据时报错', () => {
    const d = parseChartDraft('{"title":"收入翻倍","type":"radar","unit":"万元","categories":["2023","2024"],"series":[{"name":"收入","values":[1,2]}]}');
    expect(d.chart).toBe('column');
    expect(d.title).toBe('收入翻倍');
    expect(d.unit).toBe('万元');
    expect(() => parseChartDraft('{"error":"只有文字"}')).toThrow(/只有文字/);
    expect(() => parseChartDraft('{"categories":["a"],"series":[{"name":"x","values":[]}]}')).toThrow(AiOutputError);
  });
});

describe('AI：服务商设置', () => {
  it('规范化：不认识的服务商当"其他"，地址去掉结尾斜杠，空的用默认值', () => {
    expect(normalizeAiSettings({ provider: 'deepseek', apiKey: ' k ' })).toMatchObject({ baseUrl: 'https://api.deepseek.com', apiKey: 'k' });
    expect(normalizeAiSettings({ provider: 'x', baseUrl: 'https://a.com/v1/', model: 'm' })).toMatchObject({ provider: 'custom', baseUrl: 'https://a.com/v1' });
    expect(normalizeAiSettings(null).provider).toBe('deepseek');
  });

  it('能不能用：要有地址、模型和密钥；本机地址可以不要密钥', () => {
    expect(aiReady(normalizeAiSettings({ provider: 'qwen' }))).toBe(false);
    expect(aiReady(normalizeAiSettings({ provider: 'qwen', apiKey: 'k' }))).toBe(true);
    expect(aiReady(normalizeAiSettings({ provider: 'custom', baseUrl: 'http://localhost:11434/v1', model: 'qwen3' }))).toBe(true);
  });

  it('接口地址补上 /chat/completions，已经有的不重复', () => {
    expect(chatEndpoint('https://api.deepseek.com')).toBe('https://api.deepseek.com/chat/completions');
    expect(chatEndpoint('https://x.com/v1/chat/completions')).toBe('https://x.com/v1/chat/completions');
  });
});

describe('AI：调用接口', () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  const settings = normalizeAiSettings({ provider: 'deepseek', apiKey: 'sk-test' });

  const sse = (chunks: string[], status = 200) => new Response(new ReadableStream({
    start(c) { for (const s of chunks) c.enqueue(new TextEncoder().encode(s)); c.close(); },
  }), { status, headers: { 'Content-Type': 'text/event-stream' } });

  it('SSE 解析：块边界切在一行中间也能拼好', () => {
    const p = new SseParser();
    expect(p.push('data: {"a":')).toEqual([]);
    expect(p.push('1}\n\nda')).toEqual(['{"a":1}']);
    expect(p.push('ta: x\n: 注释\n')).toEqual([]);
    expect(p.flush()).toEqual(['x']);
  });

  it('流式回答：逐段回调全文，带上密钥、模型和 JSON 模式', async () => {
    const fetchMock = vi.fn(async () => sse([
      'data: {"choices":[{"delta":{"content":"你"}}]}\n\n',
      'data: {"choices":[{"delta":{"content":"好"}}]}\n\ndata: [DONE]\n\n',
    ]));
    vi.stubGlobal('fetch', fetchMock);
    const seen: string[] = [];
    const out = await chat(settings, [{ role: 'user', content: 'hi' }], { json: true, onText: (t) => seen.push(t) });
    expect(out).toBe('你好');
    expect(seen).toEqual(['你', '你好']);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.deepseek.com/chat/completions');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer sk-test');
    const body = JSON.parse(String(init.body));
    expect(body).toMatchObject({ model: 'deepseek-flash', stream: true, response_format: { type: 'json_object' } });
  });

  it('不支持流式的代理直接返回整个 JSON 也能用', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: '整段' } }] }))));
    expect(await chat(settings, [])).toBe('整段');
  });

  it('错误翻译成中文：密钥不对、余额不足、连不上', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: { message: 'invalid key' } }), { status: 401 })));
    await expect(chat(settings, [])).rejects.toThrow(/密钥不对.*invalid key/);
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 402 })));
    await expect(chat(settings, [])).rejects.toThrow(/余额不足/);
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
    await expect(chat(settings, [])).rejects.toBeInstanceOf(AiRequestError);
  });
});
