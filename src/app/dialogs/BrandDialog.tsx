import { useEffect, useRef, useState, type DragEvent } from 'react';
import type { BrandKit, SlideMaster } from '../../core/model/types';
import { BRAND_MAX_COLORS, BRAND_NAME_MAX, normalizeBrand, type BrandApplyOptions } from '../../core/brand';
import { FONTS, findFont, fontStack } from '../../core/fonts';
import { applyBrandKit, importBrandAndMaster, setBrand } from '../../core/commands';
import { Library, type BrandRecord } from '../../services/storage/library';
import { importPptxMaster, type PptxMasterImport } from '../../services/import/pptx/master';
import { resolveLook } from '../../core/looks';
import { ImportError } from '../../services/import/pptx/PptxImporter';
import { readImageBytes, readImageFile } from '../../services/platform/readImageFile';
import { useEditor, useEditorStore } from '../state/EditorContext';
import { openMasterView } from '../actions/master';
import { Modal } from '../ui/Modal';
import { Icon } from '../ui/Icon';

type Tab = 'kit' | 'saved' | 'pptx';
const TABS: readonly { id: Tab; label: string }[] = [
  { id: 'kit', label: '品牌套件' },
  { id: 'saved', label: '我的品牌' },
  { id: 'pptx', label: '从 PowerPoint 导入' },
];

/** Logo 读进来的最长边（和页脚 Logo 一样） */
const LOGO_SIDE = 512;
/** 导入母版时图片的最长边 */
const IMAGE_SIDE = 1920;

/**
 * 品牌：一家公司的品牌色、标题字体、Logo。
 * - 品牌套件：编辑这份演示的品牌，"应用"时主色成为主题色、字体成为标题字体、Logo 放到页脚角上；存到"我的品牌"以后复用。
 * - 我的品牌：本机存着的品牌，一键应用到这份演示。
 * - 从 PowerPoint 导入：读公司 PPT 模板的配色、字体、Logo，以及母版上的装饰和背景。
 */
export function BrandDialog({ onClose }: { onClose: () => void }) {
  const [tab, setTab] = useState<Tab>('kit');
  const current = useEditor((s) => s.doc.brand);
  const accent = useEditor((s) => s.doc.theme.accent);
  const [draft, setDraft] = useState<BrandKit>(() => current ?? { colors: [accent] });

  return (
    <Modal title="品牌" onClose={onClose} wide>
      <div className="tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} className={'tab' + (tab === t.id ? ' on' : '')} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>
      {tab === 'kit' && <KitEditor draft={draft} onChange={setDraft} onClose={onClose} />}
      {tab === 'saved' && <SavedBrands onEdit={(b) => { setDraft(b); setTab('kit'); }} onClose={onClose} />}
      {tab === 'pptx' && <PptxBrandImport onClose={onClose} />}
    </Modal>
  );
}

/** 品牌套件的编辑表单 */
function KitEditor({ draft, onChange, onClose }: { draft: BrandKit; onChange: (b: BrandKit) => void; onClose: () => void }) {
  const store = useEditorStore();
  const [name, setName] = useState(draft.name ?? '');
  const [use, setUse] = useState<Required<BrandApplyOptions>>({ accent: true, font: true, logo: true });
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  useEffect(() => setName(draft.name ?? ''), [draft.name]);

  const patch = (p: Partial<BrandKit>) => onChange({ ...draft, ...p });
  const setColor = (i: number, c: string) => patch({ colors: draft.colors.map((x, k) => (k === i ? c : x)) });
  const removeColor = (i: number) => patch({ colors: draft.colors.filter((_, k) => k !== i) });
  const pickLogo = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    try { patch({ logo: await readImageFile(file, LOGO_SIDE) }); } catch (e) { setError(`图片读取失败：${(e as Error).message || e}`); }
  };
  const kit = normalizeBrand({ ...draft, name });

  const apply = () => {
    if (!kit) return;
    store.dispatch(applyBrandKit(kit, use));
    onClose();
  };
  const keepOnly = () => {
    if (!kit) return;
    store.dispatch(setBrand(kit));
    onClose();
  };
  const save = async () => {
    if (!kit) return;
    await Library.saveBrand({ ...kit, name: kit.name ?? '我的品牌' });
    setNote(`已存到"我的品牌"：${kit.name ?? '我的品牌'}`);
  };

  return (
    <div className="brand-form">
      <label className="field" htmlFor="brand-name">
        <span>品牌名</span>
        <input id="brand-name" type="text" maxLength={BRAND_NAME_MAX} value={name} placeholder="例如：星火科技"
          onChange={(e) => { setName(e.target.value); patch({ name: e.target.value }); }} />
      </label>

      <div className="field">
        <span>品牌色 <span className="hint">第一个是主色，应用后成为主题色；其余是辅助色，在颜色选择里随手可用</span></span>
        <div className="brand-colors">
          {draft.colors.map((c, i) => (
            <div key={i} className="brand-color">
              <label className="brand-color-swatch" style={{ background: c }} title="点一下换颜色">
                <input type="color" value={c} aria-label={i === 0 ? '主色' : `辅助色 ${i}`} onChange={(e) => setColor(i, e.target.value.toLowerCase())} />
              </label>
              <span className="brand-color-label">{i === 0 ? '主色' : c}</span>
              {draft.colors.length > 1 && (
                <button type="button" className="icon-btn sm quiet" aria-label="去掉这个颜色" title="去掉" onClick={() => removeColor(i)}><Icon name="close" size={12} /></button>
              )}
            </div>
          ))}
          {draft.colors.length < BRAND_MAX_COLORS && (
            <button type="button" className="brand-color add" onClick={() => patch({ colors: [...draft.colors, draft.colors[draft.colors.length - 1] ?? '#888888'] })}>
              <Icon name="plus" size={14} />添加
            </button>
          )}
        </div>
      </div>

      <div className="field">
        <span>标题字体</span>
        <div className="chip-grid font-chips" role="radiogroup" aria-label="标题字体">
          <button type="button" role="radio" aria-checked={!draft.font} className={'chip' + (!draft.font ? ' on' : '')} onClick={() => patch({ font: undefined })}>不指定</button>
          {FONTS.map((f) => (
            <button key={f.id} type="button" role="radio" aria-checked={draft.font === f.id} className={'chip' + (draft.font === f.id ? ' on' : '')}
              style={{ fontFamily: fontStack(f) }} onClick={() => patch({ font: f.id })}>
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div className="field">
        <span>Logo</span>
        <div className="row">
          {draft.logo && <img className="brand-logo-preview" src={draft.logo} alt="Logo" />}
          <label className="btn small file-btn">
            <Icon name="upload" size={14} />{draft.logo ? '换一张' : '上传 Logo'}
            <input type="file" accept="image/*" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void pickLogo(f); }} />
          </label>
          {draft.logo && <button type="button" className="btn small ghost" onClick={() => patch({ logo: undefined })}>去掉</button>}
        </div>
        {error && <p className="form-error">{error}</p>}
      </div>

      <div className="brand-apply">
        <span className="hint">应用时：</span>
        <label className="check"><input type="checkbox" checked={use.accent} onChange={(e) => setUse({ ...use, accent: e.target.checked })} />主色作为主题色</label>
        <label className={'check' + (draft.font ? '' : ' disabled')}><input type="checkbox" disabled={!draft.font} checked={use.font && !!draft.font} onChange={(e) => setUse({ ...use, font: e.target.checked })} />换成品牌字体</label>
        <label className={'check' + (draft.logo ? '' : ' disabled')}><input type="checkbox" disabled={!draft.logo} checked={use.logo && !!draft.logo} onChange={(e) => setUse({ ...use, logo: e.target.checked })} />Logo 放到每页角上</label>
      </div>

      {note && <p className="hint brand-note"><Icon name="check" size={14} />{note}</p>}
      <div className="modal-foot">
        <button type="button" className="btn ghost push-left" disabled={!kit} onClick={() => void save()}><Icon name="bookmarkPlus" size={14} />存到我的品牌</button>
        <button type="button" className="btn" disabled={!kit} onClick={keepOnly} title="只记下品牌色（颜色选择里可用），不改现在的颜色、字体和 Logo">只记下品牌</button>
        <button type="button" className="btn primary" disabled={!kit} onClick={apply}>应用到这份演示</button>
      </div>
    </div>
  );
}

/** 一个品牌的小样：色条、名字、字体、Logo */
function BrandSample({ brand }: { brand: BrandKit }) {
  const font = findFont(brand.font);
  return (
    <div className="brand-sample">
      <div className="brand-strip">{brand.colors.map((c, i) => <span key={i} style={{ background: c }} />)}</div>
      <div className="brand-sample-body">
        {brand.logo && <img src={brand.logo} alt="" />}
        <strong style={font ? { fontFamily: fontStack(font) } : undefined}>{brand.name ?? '未命名品牌'}</strong>
        <span className="hint">{font ? font.label : '字体不指定'}</span>
      </div>
    </div>
  );
}

/** 我的品牌：本机存着的品牌套件 */
function SavedBrands({ onEdit, onClose }: { onEdit: (b: BrandKit) => void; onClose: () => void }) {
  const store = useEditorStore();
  const [list, setList] = useState<BrandRecord[] | null>(null);
  useEffect(() => {
    const load = () => { Library.listBrands().then(setList, () => setList([])); };
    load();
    return Library.subscribe(load);
  }, []);

  if (!list) return <p className="hint">正在读取…</p>;
  if (!list.length) return <p className="empty-note">还没有存过品牌。在"品牌套件"里设好颜色、字体和 Logo，点"存到我的品牌"，以后每份演示都能一键套上。</p>;
  return (
    <div className="brand-list">
      {list.map((r) => (
        <div key={r.id} className="brand-card">
          <BrandSample brand={r.brand} />
          <div className="brand-card-actions">
            <button type="button" className="btn small primary" onClick={() => { store.dispatch(applyBrandKit(r.brand)); onClose(); }}>应用</button>
            <button type="button" className="btn small" onClick={() => onEdit(r.brand)}>编辑</button>
            <button type="button" className="btn small ghost danger" onClick={() => void Library.removeBrand(r.id)}>删除</button>
          </div>
        </div>
      ))}
    </div>
  );
}

/** 从 PowerPoint 导入：配色、字体、Logo → 品牌；母版装饰和背景 → 母版 */
function PptxBrandImport({ onClose }: { onClose: () => void }) {
  const store = useEditorStore();
  const aspect = useEditor((s) => s.doc.aspect);
  const hasMaster = useEditor((s) => !!s.doc.master);
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [error, setError] = useState('');
  const [found, setFound] = useState<(PptxMasterImport & { file: string }) | null>(null);
  const [useBrand, setUseBrand] = useState(true);
  const [useMaster, setUseMaster] = useState(true);
  const [useBackground, setUseBackground] = useState(false);
  const tone = useEditor((s) => resolveLook(s.doc.theme).tone);

  const read = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setError('');
    setFound(null);
    try {
      const r = await importPptxMaster(new Uint8Array(await file.arrayBuffer()), file.name, { aspect, image: (b, mime) => readImageBytes(b, mime, IMAGE_SIDE) });
      setFound({ ...r, file: file.name });
      setUseBrand(!!r.brand);
      setUseMaster(!!r.master);
      // PowerPoint 缺省的白底不算品牌的一部分；有自己背景（图片、渐变、品牌色）的模板才缺省带上
      setUseBackground(!!r.background && !r.background.plain);
    } catch (e) {
      setError(e instanceof ImportError ? e.message : `读取失败：${(e as Error).message || e}`);
    } finally {
      setBusy(false);
    }
  };
  const drop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    void read(e.dataTransfer.files?.[0]);
  };
  const run = () => {
    if (!found) return;
    const bg = useBackground ? found.background : undefined;
    const objects = useMaster ? found.master?.objects : undefined;
    const master: SlideMaster | undefined = objects || bg ? { ...(objects ? { objects } : {}), ...(bg ? { background: bg.value } : {}) } : undefined;
    store.dispatch(importBrandAndMaster(useBrand ? found.brand : undefined, master, bg?.tone));
    onClose();
    if (master?.objects) openMasterView(store);
  };

  return (
    <div className="brand-import">
      <div className={'dropzone' + (over ? ' over' : '') + (busy ? ' busy' : '')}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={drop}>
        <Icon name="fileImport" size={28} />
        <strong>{busy ? '正在读取…' : found ? found.file : '把公司的 .pptx 模板拖到这里'}</strong>
        {!busy && <button type="button" className="btn" onClick={() => fileRef.current?.click()}>{found ? '换一个文件' : '选择文件'}</button>}
        <input ref={fileRef} type="file" accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation" hidden
          onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void read(f); }} />
      </div>
      {error && <p className="form-error">{error}</p>}
      {found && (
        <div className="brand-found">
          <label className={'check' + (found.brand ? '' : ' disabled')}>
            <input type="checkbox" disabled={!found.brand} checked={useBrand && !!found.brand} onChange={(e) => setUseBrand(e.target.checked)} />
            品牌：配色{found.brand?.font ? '、标题字体' : ''}{found.brand?.logo ? '、Logo' : ''}（应用到这份演示）
          </label>
          {found.brand && <BrandSample brand={found.brand} />}
          <label className={'check' + (found.master ? '' : ' disabled')}>
            <input type="checkbox" disabled={!found.master} checked={useMaster && !!found.master} onChange={(e) => setUseMaster(e.target.checked)} />
            母版装饰：{found.master ? `${found.objects} 个（Logo、色条、角标……）` : '母版上没有装饰'}{hasMaster ? '（替换现在的母版）' : ''}
          </label>
          <label className={'check' + (found.background ? '' : ' disabled')}>
            <input type="checkbox" disabled={!found.background} checked={useBackground && !!found.background} onChange={(e) => setUseBackground(e.target.checked)} />
            母版背景{!found.background ? '：没有' : found.background.plain ? '：PowerPoint 缺省的白底' : ''}
            {found.background && found.background.tone !== tone ? `（画面风格跟着换成${found.background.tone === 'dark' ? '深色' : '浅色'}的，文字才看得清）` : ''}
          </label>
        </div>
      )}
      <p className="hint">
        只读母版和主题，不导入页面内容（要整份导入请用"文件 → 导入 PowerPoint"）。母版上的文字占位符（"单击此处编辑标题"）不会带过来。
        全部在你的浏览器里完成，不上传任何内容。
      </p>
      <div className="modal-foot">
        <button type="button" className="btn ghost" onClick={onClose}>取消</button>
        <button type="button" className="btn primary" disabled={!found || (!(useBrand && found.brand) && !(useMaster && found.master) && !(useBackground && found.background))} onClick={run}>导入</button>
      </div>
    </div>
  );
}
