import * as THREE from 'three';
import { isExcludedFromBounds } from './kit/bounds';

/**
 * 舞台和画面之间的换算：三维物体投影到画面、画面上的点打到某个平面上。
 * 效果元素（ElementSlots）和自由元素（ObjectLayer）的选择框、点选、拖动都用这里，保证两者手感一致。
 *
 * 画面坐标归一化到 0～1：左上角为原点，y 向下，和画布实际像素无关。
 */

/** 画面上的一个点 */
export type ScreenPoint = [number, number];

/** 画面上的矩形 */
export interface ScreenRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 画面上的一行字（或自动折行的一段）：矩形、字号（和 h 同一个单位）、折成了几行 */
export interface TextLineRect extends ScreenRect {
  size: number;
  rows: number;
}

const _v = new THREE.Vector3();
const _box = new THREE.Box3();
const _plane = new THREE.Plane();
const _ray = new THREE.Raycaster();
const _ndc = new THREE.Vector2();

/** 世界坐标里的一点在画面上的位置；在镜头后面时返回 null */
export function projectToScreen(p: THREE.Vector3, camera: THREE.Camera): ScreenPoint | null {
  _v.copy(p).project(camera);
  if (_v.z > 1) return null;
  return [(_v.x + 1) / 2, (1 - _v.y) / 2];
}

/**
 * 一棵对象树在画面上的包围矩形（所有可见网格的包围盒投影后取外接矩形）。
 * 标记了 excludeFromBounds 的装饰物（光晕、倒影）不算。没有内容或全在镜头后面时返回 null。
 */
export function screenRectOfTree(root: THREE.Object3D, camera: THREE.Camera): ScreenRect | null {
  camera.updateMatrixWorld();
  root.updateWorldMatrix(true, true);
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
  visit(root);
  return x1 > x0 && y1 > y0 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
}

/** 几个画面点的外接矩形 */
export function rectOfPoints(points: readonly ScreenPoint[]): ScreenRect | null {
  if (!points.length) return null;
  const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
  const x0 = Math.min(...xs), y0 = Math.min(...ys);
  return { x: x0, y: y0, w: Math.max(...xs) - x0, h: Math.max(...ys) - y0 };
}

/** 画面上的点沿视线打到世界坐标里 z = planeZ 的平面上，返回交点（平行或在背后时返回 null） */
export function screenToPlane(p: ScreenPoint, planeZ: number, camera: THREE.Camera, target = new THREE.Vector3()): THREE.Vector3 | null {
  camera.updateMatrixWorld();
  _plane.set(new THREE.Vector3(0, 0, 1), -planeZ);
  _ray.setFromCamera(_ndc.set(p[0] * 2 - 1, 1 - p[1] * 2), camera);
  return _ray.ray.intersectPlane(_plane, target);
}

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();

/**
 * 把画面上从 from 到 to 的一次拖动，换算成 obj 在自身所在平面（与画面平行、过 obj 原点的 z 平面）上的位移，
 * 用 obj 父节点的坐标系表示（位置就是在父节点里设置的）。镜头倾斜、有透视时元素也能紧跟鼠标。
 */
export function dragDeltaOf(obj: THREE.Object3D, from: ScreenPoint, to: ScreenPoint, camera: THREE.Camera): [number, number] {
  obj.updateWorldMatrix(true, false);
  const z = obj.getWorldPosition(_v).z;
  const a = screenToPlane(from, z, camera, _a), b = screenToPlane(to, z, camera, _b);
  if (!a || !b) return [0, 0];
  const parent = obj.parent;
  if (parent) { parent.worldToLocal(a); parent.worldToLocal(b); }
  return [b.x - a.x, b.y - a.y];
}
