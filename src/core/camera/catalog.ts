/**
 * 镜头预设目录（纯数据）。实现在 engine/camera/presets.ts，两边用 id 对应（有单元测试保证）。
 * 所有预设最后都停在标准机位（正对画面、距离 10），这样编辑时看到的定格画面和布局一致。
 */
export interface CameraPresetInfo {
  id: string;
  label: string;
  description: string;
}

export const CAMERA_PRESETS: readonly CameraPresetInfo[] = [
  { id: 'static', label: '固定', description: '镜头不动，最稳重' },
  { id: 'push-in', label: '推进', description: '从远处缓缓推近，聚焦主体' },
  { id: 'pull-out', label: '拉远', description: '从近处拉开，展示全貌' },
  { id: 'orbit-left', label: '左环绕', description: '从左侧绕到正面' },
  { id: 'orbit-right', label: '右环绕', description: '从右侧绕到正面' },
  { id: 'crane-up', label: '升起', description: '从低处升到正面，有仰望感' },
  { id: 'crane-down', label: '俯降', description: '从高处降到正面' },
  { id: 'truck', label: '横移', description: '水平平移入画' },
  { id: 'dolly-zoom', label: '变焦推拉', description: '希区柯克式变焦，背景透视变化' },
  { id: 'low-reveal', label: '仰视揭幕', description: '从低角度近处抬起，气势强' },
  { id: 'drift', label: '呼吸漂移', description: '始终轻微漂移，画面不死板' },
  { id: 'whip', label: '甩入', description: '快速甩到正面，节奏感强' },
];

export const findCameraPreset = (id: unknown) => CAMERA_PRESETS.find((p) => p.id === id);
