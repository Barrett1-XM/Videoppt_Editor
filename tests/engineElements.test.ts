import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { ElementSlots } from '../src/engine/elements';
import { excludeFromBounds } from '../src/engine/kit/bounds';

const defs = (...keys: string[]) => keys.map((key) => ({ key, label: key, enterAt: 0 }));

/** 和引擎默认镜头一致：正对画面，距离 10 */
function camera() {
  const cam = new THREE.PerspectiveCamera(35, 16 / 9, 0.1, 200);
  cam.position.set(0, 0, 10);
  cam.lookAt(0, 0, 0);
  cam.updateMatrixWorld();
  return cam;
}

function setup() {
  const root = new THREE.Group();
  const slots = new ElementSlots(defs('title', 'card'));
  const title = slots.create('title', { y: 1 });
  title.add(new THREE.Mesh(new THREE.PlaneGeometry(4, 1)));
  const card = slots.create('card', { y: -1 });
  card.add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1)));
  card.add(excludeFromBounds(new THREE.Mesh(new THREE.PlaneGeometry(20, 20)))); // 大光晕，不算进选择框
  root.add(title, card);
  return { root, slots, title, cam: camera() };
}

describe('引擎：元素槽位', () => {
  it('只能创建声明过的元素，声明了就必须创建', () => {
    const slots = new ElementSlots(defs('title', 'subtitle'));
    expect(() => slots.create('ghost')).toThrow();
    slots.create('title');
    expect(() => slots.create('title')).toThrow();
    expect(() => slots.assertComplete()).toThrow(/subtitle/);
  });

  it('布局叠加在锚点上，恢复默认时回到原位', () => {
    const { slots, title } = setup();
    slots.apply({ title: { dx: 2, dy: -0.5, scale: 1.5, hidden: true } });
    expect(title.position.toArray()).toEqual([2, 0.5, 0]);
    expect(title.scale.x).toBe(1.5);
    expect(title.visible).toBe(false);
    slots.apply(undefined);
    expect(title.position.toArray()).toEqual([0, 1, 0]);
    expect(title.visible).toBe(true);
  });

  it('屏幕矩形：居中元素左右对称，排除装饰物，隐藏时为空', () => {
    const { slots, cam } = setup();
    const r = slots.screenRect('title', cam)!;
    expect(r.x + r.w / 2).toBeCloseTo(0.5);
    expect(r.y + r.h / 2).toBeLessThan(0.5); // 在画面上半部分
    const card = slots.screenRect('card', cam)!;
    expect(card.w).toBeLessThan(0.2); // 没被 20×20 的光晕撑大
    slots.apply({ title: { hidden: true } });
    expect(slots.screenRect('title', cam)).toBeNull();
  });

  it('点选：命中元素，空白处为空', () => {
    const { slots, cam } = setup();
    const card = slots.screenRect('card', cam)!;
    expect(slots.pick([card.x + card.w / 2, card.y + card.h / 2], cam)).toBe('card');
    expect(slots.pick([0.02, 0.02], cam)).toBeNull();
  });

  it('拖动换算：把元素拖过去后，它在屏幕上正好移动了同样的距离', () => {
    const { slots, cam } = setup();
    const before = slots.screenRect('title', cam)!;
    const [dx, dy] = slots.dragDelta('title', [0.5, 0.4], [0.6, 0.3], cam);
    expect(dx).toBeGreaterThan(0);
    expect(dy).toBeGreaterThan(0); // 屏幕向上 = 舞台 y 增大
    slots.apply({ title: { dx, dy } });
    const after = slots.screenRect('title', cam)!;
    expect(after.x - before.x).toBeCloseTo(0.1);
    expect(after.y - before.y).toBeCloseTo(-0.1);
  });
});
