import * as THREE from 'three';
import { isMasterObjectId } from '../../core/master/master';
import { STANDARD_DISTANCE, STANDARD_FOV, fitFov } from '../camera/fit';
import type { SlideObject } from '../../core/model/types';
import { OBJECT_ENTER_AT } from '../../core/objects/items';
import { resolveMotion, type ResolvedMotion } from '../../core/motion/motion';
import { disposeTree } from '../kit/dispose';
import type { LookStyle } from '../look';
import { applyEnterMotion } from '../motion/apply';
import { applyBuildTrack } from '../motion/builds';
import type { BuildTrack } from '../../core/builds/schedule';
import { objectRef } from '../../core/objects/items';
import { dragDeltaOf, projectToScreen, screenToPlane, type ScreenPoint, type ScreenRect, rectOfPoints } from '../stageGeometry';
import { buildObject, type BuiltObject } from './build';
import { POSTER_CONTEXT, type ObjectContext } from './media';
import { PLAY_PRESET } from '../../core/builds/catalog';
import type { CellPos, TableGrid } from '../../core/objects/table';
import type { MorphBox } from '../../core/morph/morph';

/**
 * 一页的自由元素层：叠在效果画面之上，每个元素一个"槽位"。
 *
 * 槽位（Group）的位置、旋转、显示隐藏、入场动画由这里按文档设置；槽位里的内容由 build.ts 画出来。
 * 只有内容（文字、样式、大小……）变了才重画这个元素，拖动、旋转只改槽位的变换，所以编辑时很轻。
 * 和效果一样，画面是时间的纯函数：入场动画在渲染前叠加上去，画完立即还原。
 */

/** 自由元素画在效果内容之后、之上（叠放顺序靠 renderOrder，数组后面的在上面），见 drawOnTop */
const RENDER_ORDER_BASE = 1000;
/** 母版元素的叠放起点：比效果内容（renderOrder 0）还早画 */
const MASTER_ORDER_BASE = -2000;
/** 线条很细，点选时框的上下各放宽这么多（舞台单位） */
const PICK_SLOP = 0.08;

interface Slot {
  group: THREE.Group;
  content?: BuiltObject;
  /** 当前内容是按什么画的（不含位置、旋转这些槽位上的属性） */
  contentKey: string;
  /** 正在画的内容的序号：更新的请求到了，旧的结果就作废 */
  token: number;
  motion?: ResolvedMotion;
}

/** 内容相关的字段：这些变了才需要重画 */
function contentKeyOf(o: SlideObject, styleKey: string): string {
  const { id: _id, x: _x, y: _y, rotation: _r, hidden: _h, locked: _l, name: _n, group: _g, motion: _m, ...content } = o;
  return styleKey + JSON.stringify(content);
}

/** 自由元素框的大小；fitH 是文本框里文字本身的高度（框拉高了时比 h 小，其他元素等于 h）；表格还有网格 */
export interface ObjectSize {
  w: number;
  h: number;
  fitH: number;
  grid?: TableGrid;
}

/** 画面上直接编辑文字时暂时不画的东西：整个元素，或者表格的一格（只是不画那一格的字） */
export interface Suppression {
  id: string;
  cell?: CellPos;
}

const PIN_SCALE = new THREE.Matrix4();
/** 标准镜头的坐标系：舞台平面在镜头前 STANDARD_DISTANCE 处 */
const PIN_SHIFT = new THREE.Matrix4().makeTranslation(0, 0, -STANDARD_DISTANCE);

export class ObjectLayer {
  readonly root = new THREE.Group();
  /**
   * 母版元素（core/master）挂在这里：每帧跟着镜头摆（pin），看起来总是在标准机位下的位置，
   * 效果的运镜、用户的镜头都带不动它们——Logo、色条每一页都在同一个地方，翻页时纹丝不动。
   */
  private readonly pinned = new THREE.Group();
  private slots = new Map<string, Slot>();
  /** 从下到上的顺序 */
  private order: string[] = [];
  private hidden = new Set<string>();
  /** 正在画面上直接编辑文字的元素（或表格的一格）：编辑框盖在上面，画面里先不画它 */
  private suppressed: Suppression | null = null;
  /** 最近一次同步的参数：暂停画某一格时要按它重画那个表格 */
  private last: { objects: readonly SlideObject[] | undefined; style: LookStyle; styleKey: string } | null = null;

  constructor(private readonly context: ObjectContext = POSTER_CONTEXT) {
    this.root.name = 'objects';
    this.pinned.name = 'master-objects';
    this.pinned.matrixAutoUpdate = false;
    this.root.add(this.pinned);
  }

  /**
   * 把母版元素摆到"标准机位看到的位置"：先换到标准镜头的坐标系，再按此刻镜头和标准镜头的视角比缩放，
   * 最后跟着此刻的镜头。镜头怎么推拉摇移、变焦，母版元素在画面上的位置和大小都不变。
   */
  pin(camera: THREE.PerspectiveCamera) {
    if (!this.pinned.children.length) return;
    camera.updateMatrixWorld();
    const half = (deg: number) => Math.tan(THREE.MathUtils.degToRad(deg / 2));
    const k = half(camera.fov) / half(fitFov(STANDARD_FOV, camera.aspect));
    this.pinned.matrix.copy(camera.matrixWorld)
      .multiply(PIN_SCALE.makeScale(k, k, 1))
      .multiply(PIN_SHIFT);
    this.pinned.matrixWorldNeedsUpdate = true;
  }

  /**
   * 按文档同步元素。位置、旋转、显示隐藏、入场动画立即生效；内容变了的元素重画，
   * 返回的 Promise 在重画完成后兑现（导出、缩略图要等它，编辑时不必等）。
   * styleKey 标识画面风格（风格、主题色、字体），风格变了所有元素都要重画。
   */
  sync(objects: readonly SlideObject[] | undefined, style: LookStyle, styleKey: string): Promise<void> {
    this.last = { objects, style, styleKey };
    const list = objects ?? [];
    const alive = new Set(list.map((o) => o.id));
    for (const [id, slot] of this.slots) if (!alive.has(id)) this.drop(id, slot);
    this.order = list.map((o) => o.id);
    this.hidden = new Set(list.filter((o) => o.hidden).map((o) => o.id));
    const jobs: Promise<void>[] = [];
    list.forEach((o, i) => {
      let slot = this.slots.get(o.id);
      if (!slot) {
        slot = { group: new THREE.Group(), contentKey: '', token: 0 };
        slot.group.name = `object:${o.id}`;
        this.slots.set(o.id, slot);
        (isMasterObjectId(o.id) ? this.pinned : this.root).add(slot.group);
      }
      slot.group.position.set(o.x, o.y, 0);
      slot.group.rotation.set(0, 0, (-(o.rotation ?? 0) * Math.PI) / 180);
      slot.group.visible = !o.hidden && !this.hidesWhole(o.id);
      slot.motion = o.motion ? resolveMotion(o.motion, OBJECT_ENTER_AT) : undefined;
      paintOrder(slot.group, o.id, i);
      const cell = this.suppressed?.id === o.id ? this.suppressed.cell ?? null : null;
      const key = contentKeyOf(o, styleKey) + (cell ? `#cell:${cell.join(',')}` : '');
      if (key !== slot.contentKey) jobs.push(this.rebuild(slot, o, style, key, i, cell));
    });
    return Promise.all(jobs).then(() => {});
  }

  private hidesWhole(id: string) {
    return this.suppressed?.id === id && !this.suppressed.cell;
  }

  /** index：在元素列表里的位置（叠放顺序） */
  private async rebuild(slot: Slot, o: SlideObject, style: LookStyle, key: string, index: number, hiddenCell: CellPos | null) {
    const token = ++slot.token;
    slot.contentKey = key;
    const built = await buildObject(o, style, { hiddenCell, context: this.context });
    if (token !== slot.token || this.slots.get(o.id) !== slot) {
      release(built);
      return;
    }
    if (slot.content) {
      slot.group.remove(slot.content.object);
      release(slot.content);
    }
    slot.content = built;
    slot.group.add(built.object);
    paintOrder(slot.group, o.id, index);
  }

  private drop(id: string, slot: Slot) {
    slot.token++;
    slot.group.removeFromParent();
    if (slot.content) release(slot.content);
    this.slots.delete(id);
  }

  clear() {
    for (const [id, slot] of this.slots) this.drop(id, slot);
    this.order = [];
  }

  /**
   * 暂时不画某个元素（null = 恢复），用于画面上直接编辑文字。编辑表格的一格时只是不画那一格的字，
   * 表格要重画，返回的 Promise 在重画完成后兑现。
   */
  suppress(target: Suppression | null): Promise<void> {
    const prev = this.suppressed;
    if (prev?.id === target?.id && prev?.cell?.join() === target?.cell?.join()) return Promise.resolve();
    this.suppressed = target;
    for (const k of [prev?.id, target?.id]) {
      const slot = k ? this.slots.get(k) : undefined;
      if (slot) slot.group.visible = !this.hidden.has(k!) && !this.hidesWhole(k!);
    }
    const touchesCell = !!prev?.cell || !!target?.cell;
    return touchesCell && this.last ? this.sync(this.last.objects, this.last.style, this.last.styleKey) : Promise.resolve();
  }

  /**
   * 在时间 t 把入场动画和点击动画叠加上去（图表的数据按时间长出来）；画完这一帧后调用返回的函数还原。
   * skip 里的元素不播动画（平滑转场里正在"移过来"的元素）。
   * tracks 是这一帧的点击动画，键是引用（obj:id）；bt 是点击动画用的时间（见 ElementSlots.applyMotions）。
   * 要等点击才出现的元素，入场动画不播；图表的数据在它出现时才开始长。
   */
  applyMotions(
    t: number, amplitude = 1, skip?: ReadonlyMap<string, unknown>, tracks?: ReadonlyMap<string, BuildTrack>, bt = t, clock?: MediaClock,
  ): () => void {
    const undo: (() => void)[] = [];
    for (const [id, slot] of this.slots) {
      if (!slot.group.visible) continue;
      if (slot.content?.media) slot.content.media(clock ? mediaLocal(tracks?.get(objectRef(id)), slot.motion?.delay, clock) : null);
      const track = skip?.has(id) ? undefined : tracks?.get(objectRef(id));
      const enter = track?.hiddenAtStart ? track.events.find((e) => e.kind === 'enter') : undefined;
      slot.content?.animate?.(enter ? Math.max(0, bt - enter.begin) + (slot.motion?.delay ?? OBJECT_ENTER_AT) : t);
      if (slot.motion && !skip?.has(id) && !track?.hiddenAtStart) undo.push(applyEnterMotion(slot.group, slot.motion, t, amplitude));
      if (track) undo.push(applyBuildTrack(slot.group, track, bt, amplitude));
    }
    return () => { for (let i = undo.length - 1; i >= 0; i--) undo[i](); };
  }

  /** 导出时：等所有视频跳到这一帧（applyMotions 之后、画之前） */
  settleMedia(): Promise<void> {
    const jobs: Promise<void>[] = [];
    for (const slot of this.slots.values()) if (slot.group.visible && slot.content?.settle) jobs.push(slot.content.settle());
    return Promise.all(jobs).then(() => {});
  }

  /**
   * 平滑转场：把元素摆到给定的框里（中心、角度；宽高按元素实际画出来的大小缩放）。
   * 画完这一帧后调用返回的函数还原。
   */
  applyMorph(boxes: ReadonlyMap<string, MorphBox>): () => void {
    const undo: (() => void)[] = [];
    for (const [id, box] of boxes) {
      const slot = this.slots.get(id);
      if (!slot?.content || !slot.content.w || !slot.content.h) continue;
      const g = slot.group;
      const saved = { p: g.position.clone(), r: g.rotation.z, s: g.scale.clone() };
      g.position.set(box.x, box.y, saved.p.z);
      g.rotation.z = (-box.rotation * Math.PI) / 180;
      g.scale.set(box.w / slot.content.w, box.h / slot.content.h, 1);
      undo.push(() => { g.position.copy(saved.p); g.rotation.z = saved.r; g.scale.copy(saved.s); });
    }
    return () => undo.forEach((u) => u());
  }

  /** 元素什么时候（动画时间）入场完毕（出画检查用） */
  settledAt(id: string): number {
    const m = this.slots.get(id)?.motion;
    return m ? m.delay + m.duration : 0;
  }

  /** 从上到下的 id（点选时上面的优先） */
  idsTopFirst(): string[] {
    return [...this.order].reverse();
  }

  /** 元素框的实际大小（文本框的高度由内容决定）和文本框里文字本身的高度；还没画好时返回 null */
  size(id: string): ObjectSize | null {
    const c = this.slots.get(id)?.content;
    return c ? { w: c.w, h: c.h, fitH: c.fitH ?? c.h, grid: c.grid } : null;
  }

  /**
   * 元素框四个角在画面上的位置：左上、右上、右下、左下（跟着元素旋转）。
   * 正在直接编辑文字的元素虽然不画，位置照样给出（编辑框要盖在那里）。
   */
  corners(id: string, camera: THREE.Camera): ScreenPoint[] | null {
    const slot = this.slots.get(id);
    if (!slot?.content || this.hidden.has(id)) return null;
    const { w, h } = slot.content;
    camera.updateMatrixWorld();
    slot.group.updateWorldMatrix(true, false);
    const pts: ScreenPoint[] = [];
    for (const [x, y] of [[-w / 2, h / 2], [w / 2, h / 2], [w / 2, -h / 2], [-w / 2, -h / 2]]) {
      const p = projectToScreen(new THREE.Vector3(x, y, 0).applyMatrix4(slot.group.matrixWorld), camera);
      if (!p) return null;
      pts.push(p);
    }
    return pts;
  }

  /** 元素在画面上的外接矩形 */
  rect(id: string, camera: THREE.Camera): ScreenRect | null {
    const c = this.corners(id, camera);
    return c ? rectOfPoints(c) : null;
  }

  /** 画面上这一点落在哪个元素上（按元素自己的框精确判断，旋转过的也准；上层优先） */
  pick(p: ScreenPoint, camera: THREE.Camera): string | null {
    for (const id of this.idsTopFirst()) {
      const slot = this.slots.get(id)!;
      // 母版元素在普通视图里点不到（在母版视图里编辑），点击穿过它们落到下面的效果元素上
      if (!slot.content || !slot.group.visible || isMasterObjectId(id)) continue;
      slot.group.updateWorldMatrix(true, false);
      const hit = screenToPlane(p, slot.group.getWorldPosition(new THREE.Vector3()).z, camera);
      if (!hit) continue;
      slot.group.worldToLocal(hit);
      const { w, h } = slot.content;
      const slopY = h < PICK_SLOP * 2 ? PICK_SLOP : 0;
      if (Math.abs(hit.x) <= w / 2 && Math.abs(hit.y) <= h / 2 + slopY) return id;
    }
    return null;
  }

  /** 画面上的一次拖动换算成元素位置（舞台坐标）的变化 */
  dragDelta(id: string, from: ScreenPoint, to: ScreenPoint, camera: THREE.Camera): [number, number] {
    const slot = this.slots.get(id);
    return slot ? dragDeltaOf(slot.group, from, to, camera) : [0, 0];
  }
}

/** 换掉、删掉一个元素的内容：three 物体和视频、离屏贴图都释放 */
function release(content: BuiltObject) {
  content.release?.();
  disposeTree(content.object);
}

/** 视频起播用的时钟：真实时间（页内秒）和整体节奏（动画时间 = 真实时间 × pace） */
export interface MediaClock {
  real: number;
  pace: number;
}

/**
 * 视频开始播放以后过了多少秒（真实时间，负数 = 还没开始）。enterDelay 是它入场动画的开始时刻。起播时刻（动画时间）：
 * 动画窗格里有"播放视频"这一项时是它的开始时刻（还没点到时是 Infinity）；否则是元素出现的时刻
 * （点击出现的按那一项，带入场动画的按动画开始，都没有就是自由元素缺省的入场时刻）。
 */
export function mediaLocal(track: BuildTrack | undefined, enterDelay: number | undefined, clock: MediaClock): number | null {
  const play = track?.events.find((e) => e.kind === 'emphasis' && e.preset === PLAY_PRESET);
  const enter = track?.hiddenAtStart ? track.events.find((e) => e.kind === 'enter') : undefined;
  const begin = play?.begin ?? enter?.begin ?? enterDelay ?? OBJECT_ENTER_AT;
  if (!Number.isFinite(begin)) return null;
  return clock.real - begin / clock.pace;
}

/**
 * 自由元素总是画在效果内容上面，叠放顺序只看 renderOrder：关掉深度测试，
 * 否则效果里离镜头更近的东西（z > 0 的标题、卡片）会把它挡住。
 */
function drawOnTop(root: THREE.Object3D, order: number) {
  root.traverse((o) => {
    o.renderOrder = order;
    const mat = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
    if (mat) for (const m of Array.isArray(mat) ? mat : [mat]) m.depthTest = false;
  });
}

/**
 * 母版元素垫在最底下：比效果内容先画（renderOrder 是负的），打开深度测试、不写深度，
 * 所以效果里在舞台平面前面的东西（标题、卡片、产品）都盖在它上面，和 PowerPoint 母版一样在最底层。
 */
function drawUnder(root: THREE.Object3D, order: number) {
  root.traverse((o) => {
    o.renderOrder = order;
    const mat = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
    if (mat) for (const m of Array.isArray(mat) ? mat : [mat]) { m.depthTest = true; m.depthWrite = false; }
  });
}

/** 按元素种类（母版元素还是页面元素）和叠放位置设好画的顺序 */
function paintOrder(root: THREE.Object3D, id: string, index: number) {
  if (isMasterObjectId(id)) drawUnder(root, MASTER_ORDER_BASE + index);
  else drawOnTop(root, RENDER_ORDER_BASE + index);
}
