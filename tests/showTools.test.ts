import { describe, expect, it, vi } from 'vitest';
import { ShowTools, handleToolKey } from '../src/app/presenter/showTools';
import { Show } from '../src/app/presenter/show';
import { createPresentation, createSlide } from '../src/core/model/factory';
import { createBuild } from '../src/core/builds';

/** v1.13：放映工具（激光笔、画笔、黑屏、页码跳转、总览）和点击动画的放映进度 */

const key = (k: string) => ({ key: k, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false }) as KeyboardEvent;

describe('放映工具的按键', () => {
  it('数字 + 回车跳到那一页；超出页数不跳', () => {
    const tools = new ShowTools();
    const goTo = vi.fn();
    const nav = { count: 12, goTo };
    expect(handleToolKey(key('1'), tools, nav, false)).toBe(true);
    expect(handleToolKey(key('2'), tools, nav, false)).toBe(true);
    expect(tools.jump).toBe('12');
    expect(handleToolKey(key('Enter'), tools, nav, true)).toBe(true);
    expect(goTo).toHaveBeenCalledWith(11);
    expect(tools.jump).toBe('');
    handleToolKey(key('9'), tools, nav, false);
    handleToolKey(key('9'), tools, nav, false);
    handleToolKey(key('Enter'), tools, nav, true);
    expect(goTo).toHaveBeenCalledTimes(1);
    // 没输入页码时回车照常是"下一步"
    expect(handleToolKey(key('Enter'), tools, nav, true)).toBe(false);
  });

  it('工具开关；黑屏时翻页键只回到画面；Esc 一层层退回，最后才交给放映', () => {
    const tools = new ShowTools();
    const nav = { count: 3, goTo: () => {} };
    handleToolKey(key('L'), tools, nav, false);
    expect(tools.tool).toBe('laser');
    handleToolKey(key('p'), tools, nav, false);
    expect(tools.tool).toBe('pen');
    handleToolKey(key('b'), tools, nav, false);
    expect(tools.blank).toBe('black');
    expect(handleToolKey(key('ArrowRight'), tools, nav, true)).toBe(true);
    expect(tools.blank).toBeNull();
    handleToolKey(key('w'), tools, nav, false);
    handleToolKey(key('g'), tools, nav, false);
    expect(handleToolKey(key('Escape'), tools, nav, false)).toBe(true);
    expect(tools.overview).toBe(false);
    expect(handleToolKey(key('Escape'), tools, nav, false)).toBe(true);
    expect(tools.blank).toBeNull();
    expect(handleToolKey(key('Escape'), tools, nav, false)).toBe(true);
    expect(tools.tool).toBe('none');
    expect(handleToolKey(key('Escape'), tools, nav, false)).toBe(false);
    // 带 Ctrl 的不归放映工具管
    expect(handleToolKey({ ...key('p'), ctrlKey: true } as KeyboardEvent, tools, nav, false)).toBe(false);
  });

  it('画笔：画线、擦掉；激光点只在拿着激光笔时有', () => {
    const tools = new ShowTools();
    tools.setLaser([0.5, 0.5]);
    expect(tools.laser).toBeNull();
    tools.toggleTool('laser');
    tools.setLaser([0.5, 0.5]);
    expect(tools.laser).toEqual([0.5, 0.5]);
    tools.toggleTool('pen');
    expect(tools.laser).toBeNull();
    tools.beginStroke([0, 0]);
    tools.extendStroke([1, 1]);
    expect(tools.strokes).toEqual([{ points: [[0, 0], [1, 1]] }]);
    tools.clearInk();
    expect(tools.strokes).toEqual([]);
  });
});

/** 等翻页准备好（场景准备是异步的），再画一帧转场早已结束的画面 */
async function finishTurn(show: Show, later: number) {
  await new Promise((r) => setTimeout(r, 0));
  show.render(performance.now() + later);
}

describe('放映进度：点击动画', () => {
  async function started() {
    const bullets = createSlide('bullets', { items: [{ head: 'A', desc: '' }, { head: 'B', desc: '' }] });
    bullets.builds = [createBuild('card1', 'enter'), createBuild('card2', 'enter'), createBuild('card1', 'emphasis', 'with', 'dim')];
    const doc = createPresentation({ slides: [createSlide('title'), bullets, createSlide('title')] });
    const show = new Show(doc, 1);
    await show.begin([]);
    return show;
  }

  it('"下一步"先一步步播点击动画，播完才翻页；"上一步"先撤回', async () => {
    const show = await started();
    expect(show.steps).toBe(2);
    expect(show.nextStep()!.map((b) => b.ref)).toEqual(['card1']);
    show.go(1);
    expect(show.step).toBe(1);
    expect(show.nextStep()!.map((b) => b.ref)).toEqual(['card2', 'card1']);
    show.go(-1);
    expect(show.step).toBe(0);
    show.go(1);
    show.go(1);
    expect(show.step).toBe(2);
    expect(show.nextStep()).toBeNull();
    expect(show.current).toBe(1);
    expect(show.go(1)).toBe(true); // 翻页（转场开始）
    await finishTurn(show, 10_000);
    expect(show.current).toBe(2);
    expect(show.step).toBe(0);
  });

  it('往回翻到有点击动画的页，停在点完的样子', async () => {
    const show = await started();
    show.go(1);
    show.go(1);
    show.go(1);
    await finishTurn(show, 10_000);
    expect(show.current).toBe(2);
    show.go(-1);
    await finishTurn(show, 20_000);
    expect(show.current).toBe(1);
    expect(show.step).toBe(2);
    show.goTo(0);
    await finishTurn(show, 30_000);
    expect(show.current).toBe(0);
  });
});
