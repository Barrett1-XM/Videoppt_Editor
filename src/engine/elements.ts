import * as THREE from 'three';
import { resolveLayout, type ElementLayouts } from '../core/layout/layout';
import { resolveMotion, type EnterMotions, type ResolvedMotion } from '../core/motion/motion';
import type { ElementDef } from '../core/effects/types';
import { isExcludedFromBounds } from './kit/bounds';
import { applyEnterMotion } from './motion/apply';

/** 元素在画面上的位置，归一化到 0~1（左上角为原点，y 向下），和画布实际像素无关 */
export interface ScreenRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 画面上的一个点，归一化到 0~1（左上角为原点，y 向下） */
export type ScreenPoint = [number, number];

/** 元素的默认位置（舞台单位）。缩放以这个点为中心，所以应当放在元素的视觉中心 */
export interface ElementAnchor {
  x?: number;
  y?: number;
  z?: number;
}

interface Slot {
  group: THREE.Group;
  anchor: THREE.Vector3;
  /** 用户换的入场动画（没有 = 用效果自带的） */
  motion?: ResolvedMotion;
}

/** 元素被换了入场动画时，效果自带的入场动画直接跳到结束：用这个时间算 */
export const ENTRANCE_DONE = 1e4;

const _v = new THREE.Vector3();
const _box = new THREE.Box3();
const _plane = new THREE.Plane();
const _ray = new THREE.Raycaster();
/** 效果自带入场动画的估计时长（秒），见 settledAt */
const SETTLE = 1.2;

const _hit = [new THREE.Vector3(), new THREE.Vector3()];

/**
 * 一页里所有可调整元素的容器。
 *
 * 每个元素是一个 Group（"槽位"）：效果把元素的内容放进去，位置写成相对锚点的坐标。
 * 槽位自身的变换归引擎管：用户布局决定它的位置、缩放、可见性；用户换的入场动画在渲染时
 * 临时叠加在它上面，画完立即还原。效果的 update(t) 不能改槽位自身的变换。
 * 这样效果自带的动画、用户摆放、用户换的入场动画三者互不干扰，叠加后仍然是时间的纯函数。
 */
export class ElementSlots {
  private slots = new Map<string, Slot>();
  private readonly defs: Map<string, ElementDef>;

  /** declared：效果元数据里声明的元素，只允许创建这些 */
  constructor(declared: readonly ElementDef[]) {
    this.defs = new Map(declared.map((d) => [d.key, d]));
  }

  create(key: string, anchor: ElementAnchor = {}): THREE.Group {
    if (!this.defs.has(key)) throw new Error(`元素 ${key} 没有在效果元数据的 elements 里声明`);
    if (this.slots.has(key)) throw new Error(`元素 ${key} 被创建了两次`);
    const a = new THREE.Vector3(anchor.x ?? 0, anchor.y ?? 0, anchor.z ?? 0);
    const group = new THREE.Group();
    group.name = `element:${key}`;
    group.position.copy(a);
    this.slots.set(key, { group, anchor: a });
    return group;
  }

  /** 效果创建完后调用：声明了却没创建的元素会让编辑器出现"选不中"的条目，直接报错 */
  assertComplete() {
    const missing = [...this.defs.keys()].filter((k) => !this.slots.has(k));
    if (missing.length) throw new Error(`效果声明了元素但没有创建：${missing.join('、')}`);
  }

  keys(): string[] {
    return [...this.slots.keys()];
  }

  /** 把用户布局应用到各个槽位（没有调整的元素回到默认位置） */
  apply(layouts: ElementLayouts | undefined) {
    for (const [key, { group, anchor }] of this.slots) {
      const l = resolveLayout(layouts?.[key]);
      group.position.set(anchor.x + l.dx, anchor.y + l.dy, anchor.z);
      group.scale.setScalar(l.scale);
      group.visible = !l.hidden;
    }
  }

  /** 设置用户换的入场动画（没有的元素恢复成效果自带的） */
  setMotions(motions: EnterMotions | undefined) {
    for (const [key, slot] of this.slots) {
      const m = motions?.[key];
      slot.motion = m ? resolveMotion(m, this.defs.get(key)!.enterAt) : undefined;
    }
  }

  /** 效果自带的入场动画该用的时间：元素被换了入场动画时直接跳到结束 */
  entranceTime(key: string, t: number): number {
    return this.slots.get(key)?.motion ? ENTRANCE_DONE : t;
  }

  /**
   * 元素大约在什么时候（动画时间）入场完毕、停稳。用于出画检查：入场过程中飞出画面是动画本身，不算问题。
   * 效果自带的入场动画没有精确时长，按入场开始后 SETTLE 秒估计。
   */
  settledAt(key: string): number {
    const m = this.slots.get(key)?.motion;
    return m ? m.delay + m.duration : (this.defs.get(key)?.enterAt ?? 0) + SETTLE;
  }

  /** 在时间 t 把用户换的入场动画叠加上去；画完这一帧后调用返回的函数还原 */
  applyMotions(t: number): () => void {
    const undo: (() => void)[] = [];
    for (const slot of this.slots.values()) if (slot.motion) undo.push(applyEnterMotion(slot.group, slot.motion, t));
    return () => undo.forEach((u) => u());
  }

  /** 元素在画面上的包围矩形。隐藏、没有内容或在镜头后面时返回 null */
  screenRect(key: string, camera: THREE.Camera): ScreenRect | null {
    const slot = this.slots.get(key);
    if (!slot || !slot.group.visible) return null;
    camera.updateMatrixWorld();
    slot.group.updateWorldMatrix(true, true);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const visit = (o: THREE.Object3D) => {
      if (!o.visible || isExcludedFromBounds(o)) return;
      const geo = (o as THREE.Mesh).geometry as THREE.BufferGeometry | undefined;
      if ((o as THREE.Mesh).isMesh && geo) {
        if (!geo.boundingBox) geo.computeBoundingBox();
        _box.copy(geo.boundingBox!);
        for (let i = 0; i < 8; i++) {
          _v.set(i & 1 ? _box.max.x : _box.min.x, i & 2 ? _box.max.y : _box.min.y, i & 4 ? _box.max.z : _box.min.z);
          _v.applyMatrix4(o.matrixWorld).project(camera);
          if (_v.z > 1) continue; // 在镜头后面
          const sx = (_v.x + 1) / 2, sy = (1 - _v.y) / 2;
          x0 = Math.min(x0, sx); y0 = Math.min(y0, sy);
          x1 = Math.max(x1, sx); y1 = Math.max(y1, sy);
        }
      }
      o.children.forEach(visit);
    };
    visit(slot.group);
    return x1 > x0 && y1 > y0 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
  }

  /** 画面上某一点处的元素。重叠时取面积最小的，这样压在大元素上的小元素也能点中 */
  pick(p: ScreenPoint, camera: THREE.Camera): string | null {
    let best: string | null = null;
    let bestArea = Infinity;
    for (const key of this.slots.keys()) {
      const r = this.screenRect(key, camera);
      if (!r || p[0] < r.x || p[0] > r.x + r.w || p[1] < r.y || p[1] > r.y + r.h) continue;
      if (r.w * r.h < bestArea) { best = key; bestArea = r.w * r.h; }
    }
    return best;
  }

  /**
   * 把画面上从 from 到 to 的一次拖动，换算成元素在自身平面（与画面平行的 z 平面）上的位移。
   * 返回舞台单位 [dx, dy]，y 向上，可以直接加到 ElementLayout 上。镜头倾斜时也能让元素紧跟鼠标。
   */
  dragDelta(key: string, from: ScreenPoint, to: ScreenPoint, camera: THREE.Camera): [number, number] {
    const slot = this.slots.get(key);
    if (!slot) return [0, 0];
    camera.updateMatrixWorld();
    slot.group.updateWorldMatrix(true, false);
    const z = slot.group.getWorldPosition(_v).z;
    _plane.set(new THREE.Vector3(0, 0, 1), -z);
    const points = [from, to].map((p, i) => {
      _ray.setFromCamera(new THREE.Vector2(p[0] * 2 - 1, 1 - p[1] * 2), camera);
      return _ray.ray.intersectPlane(_plane, _hit[i]);
    });
    if (!points[0] || !points[1]) return [0, 0];
    // 换到槽位父节点的坐标系，布局偏移是在那里生效的
    const parent = slot.group.parent;
    if (parent) { parent.worldToLocal(points[0]); parent.worldToLocal(points[1]); }
    return [points[1].x - points[0].x, points[1].y - points[0].y];
  }
}
