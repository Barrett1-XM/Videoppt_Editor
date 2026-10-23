import type * as THREE from 'three';

/**
 * 标记一个对象不参与元素的包围框计算（选择框、点选、吸附）。
 * 用于大面积的装饰物，例如光晕、地面反光、倒影：它们跟着元素移动，但不应该把选择框撑大。
 */
export function excludeFromBounds<T extends THREE.Object3D>(obj: T): T {
  obj.userData.excludeFromBounds = true;
  return obj;
}

export const isExcludedFromBounds = (obj: THREE.Object3D) => obj.userData.excludeFromBounds === true;
