import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { EffectCatalog } from '../src/core/effects/catalog';
import { elementsOf, fieldsFor } from '../src/core/effects/types';
import { normalizeProps } from '../src/core/effects/props';
import { createPresentation, createSlide } from '../src/core/model/factory';
import { assetRefs, parseProject, serializeProject } from '../src/core/io/projectFile';
import { changeSlideEffect } from '../src/core/commands';
import { EditorStore } from '../src/core/store/EditorStore';
import { brightAlbedo, meterExposure } from '../src/engine/kit/studio';
import type { LookStyle } from '../src/engine/look';

const keys = (effect: string, variant: string) => elementsOf(EffectCatalog.require(effect), {}, variant).map((e) => e.key);

describe('产品主角页面', () => {
  it('发布会大字：只有产品压字版式有产品元素和产品图字段', () => {
    expect(keys('headline', 'sweep')).toEqual(['kicker', 'title', 'subtitle']);
    expect(keys('headline', 'product')).toContain('product');
    const meta = EffectCatalog.require('headline');
    expect(fieldsFor(meta, 'mask').map((f) => f.key)).not.toContain('image');
    expect(fieldsFor(meta, 'product').map((f) => f.key)).toContain('image');
  });

  it('设备样机：电脑加手机版式多一台手机和第二张截图，且不能再选设备种类', () => {
    const meta = EffectCatalog.require('device');
    expect(keys('device', 'center')).not.toContain('phone');
    expect(keys('device', 'duo')).toContain('phone');
    expect(fieldsFor(meta, 'duo').map((f) => f.key)).toContain('screen2');
    expect(fieldsFor(meta, 'duo').map((f) => f.key)).not.toContain('device');
    expect(fieldsFor(meta, 'right').map((f) => f.key)).not.toContain('screen2');
  });

  it('3D 模型字段只认素材引用，网址和乱写的值都变成空（显示示意产品）', () => {
    const meta = EffectCatalog.require('product');
    expect(normalizeProps(meta, { model: 'asset:mdl001' }).model).toBe('asset:mdl001');
    expect(normalizeProps(meta, { model: 'https://example.com/a.glb' }).model).toBe('');
    expect(normalizeProps(meta, { model: 42 }).model).toBe('');
    expect(normalizeProps(meta, {}).model).toBe('');
  });

  it('存文件时带上模型素材，和音乐一起、不重复；存了再打开模型还在', () => {
    const doc = createPresentation({
      title: 't',
      slides: [createSlide('product', { model: 'asset:mdl001' }), createSlide('product', { model: 'asset:mdl001' }), createSlide('product', { model: 'asset:mdl002' })],
    });
    doc.music = { src: 'asset:song' };
    expect(assetRefs(doc).sort()).toEqual(['mdl001', 'mdl002', 'song']);
    const back = parseProject(serializeProject(doc));
    expect(back.slides.map((s) => s.props.model)).toEqual(['asset:mdl001', 'asset:mdl001', 'asset:mdl002']);
  });

  it('换页面类型时标题沿用，上传的模型不会跟过去', () => {
    const store = new EditorStore(createPresentation({ title: 't', slides: [createSlide('product', { title: '耳机', model: 'asset:mdl001' })] }));
    const id = store.getState().doc.slides[0].id;
    store.dispatch(changeSlideEffect(id, 'device'));
    const slide = store.getState().doc.slides[0];
    expect(slide.props.title).toBe('耳机');
    expect(slide.props.model).toBeUndefined();
  });
});

describe('棚拍测光', () => {
  const dark = { tone: 'dark' } as LookStyle;
  const light = { tone: 'light' } as LookStyle;
  const box = (color: string, size = 1, metalness = 0) =>
    new THREE.Mesh(new THREE.BoxGeometry(size, size, size), new THREE.MeshStandardMaterial({ color, metalness }));

  it('大面积白色外壳压低曝光，深色产品保持满亮度，深色风格比浅色风格压得更多', () => {
    const white = box('#f2f2f2');
    const charcoal = box('#2a2b30');
    expect(meterExposure(charcoal, dark, 0.75)).toBe(1);
    const d = meterExposure(white, dark, 0.75);
    expect(d).toBeLessThan(0.5);
    expect(d).toBeLessThan(meterExposure(white, light, 1));
  });

  it('按面积算：一小块白色 Logo 不影响曝光；金属不计入', () => {
    const product = new THREE.Group();
    product.add(box('#2a2b30', 2), box('#ffffff', 0.2));
    expect(brightAlbedo(product)).toBeLessThan(0.05);
    expect(meterExposure(product, dark, 0.75)).toBe(1);
    const metal = box('#ffffff', 1, 1);
    expect(brightAlbedo(metal)).toBe(0);
    expect(meterExposure(metal, dark, 0.75)).toBe(1);
  });
});
