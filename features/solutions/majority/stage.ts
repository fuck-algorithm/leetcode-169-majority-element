import type { CanvasArrow, CanvasNode, MetricItem, NodeStatus } from '../../../types';

/**
 * 逻辑画布 1200×720。数组占据左侧主舞台，右侧纵向泳道放候选/票数/结果等标量，
 * 底部网格放计数表。所有坐标只由“元素个数”推导：同一元素跨步骤、跨解法
 * 都落在同一套规则上，D3 的 keyed join 才能表现为“元素在动”，而不是整屏重建。
 */
export const STAGE = {
  width: 1200,
  height: 720,
  arrayY: 210,
  arrayCenterX: 470,
  maxSpan: 760,
  maxPitch: 220,
  minPitch: 46,
  maxRadius: 28,
  laneX: 950,
  laneY1: 200,
  laneY2: 380,
  laneY3: 560,
  gridX: 120,
  gridY: 470,
  // 计数格半径 26、内部文字最长「−123 × 16」，列距必须 ≥ 2r + 16。
  gridPitchX: 140,
  gridPitchY: 118,
  gridColumns: 6
} as const;

export type ArrayGeometry = { pitch: number; startX: number; radius: number };

/** 一个字符在 12px 粗体下约占 7px；标签半径 = 内边距 + 半字宽。 */
export function radiusForLabel(label: string, base: number): number {
  const needed = 10 + label.length * 7;
  return Math.max(base, needed);
}

export function arrayGeometry(length: number): ArrayGeometry {
  // 元素少时拉大节距，让数组铺开占据画布主体；元素多时收缩，保持最小间距。
  const pitch =
    length <= 9
      ? Math.max(104, Math.min(STAGE.maxPitch, STAGE.maxSpan / Math.max(length - 1, 1)))
      : Math.max(STAGE.minPitch, STAGE.maxSpan / Math.max(length - 1, 1));
  // 节点最小间距 ≥ 2 × radius + 16：密排时自动缩小半径。
  const baseRadius = Math.min(
    STAGE.maxRadius,
    Math.max(13, Math.floor(Math.min(pitch, 2 * STAGE.maxRadius + 16) / 2) - 8)
  );
  const startX = length <= 1 ? STAGE.arrayCenterX : STAGE.arrayCenterX - (pitch * (length - 1)) / 2;
  return { pitch, startX, radius: baseRadius };
}

export function slotX(position: number, length: number): number {
  const { pitch, startX } = arrayGeometry(length);
  return startX + pitch * position;
}

/** 底部计数表的格位：按“首次出现的先后”排布，新格子只追加，不重排已有格子。 */
export function gridPosition(order: number): { x: number; y: number } {
  const column = order % STAGE.gridColumns;
  const row = Math.floor(order / STAGE.gridColumns);
  return {
    x: STAGE.gridX + column * STAGE.gridPitchX,
    y: STAGE.gridY + row * STAGE.gridPitchY
  };
}

export type ArrayStatusInput = {
  /** 当前焦点下标（每帧最多一个） */
  current?: number | null;
  /** 正在比较的下标（每帧最多两个） */
  compare?: number | null;
  /** 下标小于该值的元素已完成扫描，转 visited 留痕 */
  visitedBefore?: number;
  /** 这些数值的槽位符合最终结论，标记 done */
  doneValues?: readonly number[];
};

export function resolveSlotStatus(index: number, value: number, input: ArrayStatusInput): NodeStatus {
  if (input.current != null && index === input.current) {
    return 'current';
  }
  if (input.compare != null && index === input.compare) {
    return 'compare';
  }
  if (input.doneValues?.includes(value)) {
    return 'done';
  }
  if (input.visitedBefore != null && index < input.visitedBefore) {
    return 'visited';
  }
  return 'idle';
}

type SlotNodeOptions = {
  idPrefix?: string;
  badge?: (index: number, position: number) => string;
  sublabel?: (index: number, position: number) => string;
};

/**
 * 数组槽位：id 固定为 a{index}，label 永远是元素值，跨步骤复用同一 DOM。
 * `positions[index]` 让排序类解法把元素摆到它的名次槽位。
 */
export function arrayNodesAt(
  nums: readonly number[],
  positions: readonly number[],
  input: ArrayStatusInput = {},
  options: SlotNodeOptions = {}
): CanvasNode[] {
  const { radius } = arrayGeometry(nums.length);
  return nums.map((value, index) => ({
    id: `a${index}`,
    label: String(value),
    x: slotX(positions[index] ?? index, nums.length),
    y: STAGE.arrayY,
    badge: options.badge?.(index, positions[index] ?? index) ?? `#${index}`,
    sublabel: options.sublabel?.(index, positions[index] ?? index) ?? `nums[${index}]`,
    radius,
    status: resolveSlotStatus(index, value, input)
  }));
}

export function arrayNodes(nums: readonly number[], input: ArrayStatusInput = {}): CanvasNode[] {
  return arrayNodesAt(nums, nums.map((_, index) => index), input);
}

export function laneNode(
  id: string,
  label: string | number,
  position: { x: number; y: number },
  status: NodeStatus,
  sublabel: string,
  radius = 30
): CanvasNode {
  return { id, label: String(label), x: position.x, y: position.y, radius, sublabel, status };
}

export type ArrowSpec = {
  id: string;
  from: { x: number; y: number };
  to: { x: number; y: number };
  text: string;
  kind?: CanvasArrow['kind'];
  curve?: number;
  labelPosition?: number;
};

export function makeArrow(spec: ArrowSpec): CanvasArrow {
  return {
    id: spec.id,
    from: spec.from,
    to: spec.to,
    text: spec.text,
    kind: spec.kind ?? 'transfer',
    curve: spec.curve ?? 0,
    labelPosition: spec.labelPosition ?? 0.5,
    labelOffset: { x: 0, y: -10 }
  };
}

/** 从数组槽位下沿指向目标：弧线避开槽位下方的索引标签。 */
export function slotArrow(
  id: string,
  x: number,
  target: { x: number; y: number },
  text: string,
  options: { kind?: CanvasArrow['kind']; curve?: number } = {}
): CanvasArrow {
  return makeArrow({
    id,
    from: { x, y: STAGE.arrayY + 36 },
    to: target,
    text,
    kind: options.kind ?? 'transfer',
    curve: options.curve ?? 30,
    labelPosition: 0.55
  });
}

export function metricItem(label: string, value: string | number): MetricItem {
  return { label, value };
}

/** 多数元素的门槛：出现次数必须 ≥ ⌊n/2⌋ + 1。 */
export function thresholdOf(length: number): number {
  return Math.floor(length / 2) + 1;
}
