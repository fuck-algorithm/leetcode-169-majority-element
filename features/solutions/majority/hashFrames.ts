import type { CanvasFrame, CanvasNode, NodeStatus } from '../../../types';
import { arrayNodes, gridPosition, laneNode, metricItem, slotArrow, thresholdOf } from './stage';

/**
 * 哈希计数的画布帧：数组 + 底部计数格 + 多数门槛卡。
 * 计数格按“首次出现的先后”占位，只追加不重排；已有格原地更新计数。
 */

const THRESHOLD_POS = { x: 1120, y: 560 };

export type Bucket = { value: number; count: number };

export type CountSnapshot = {
  index: number;
  buckets: Bucket[];
  /** 本步正在被读入的值 */
  highlight: number | null;
};

/** 值 -> 计数格次序（首次出现的先后）。 */
export function orderOfValues(nums: readonly number[]): Map<number, number> {
  const order = new Map<number, number>();
  for (const value of nums) {
    if (!order.has(value)) {
      order.set(value, order.size);
    }
  }
  return order;
}

function bucketNodes(nums: readonly number[], snapshot: CountSnapshot, doneValue: number | null): CanvasNode[] {
  const order = orderOfValues(nums);
  const threshold = thresholdOf(nums.length);
  return snapshot.buckets.map((bucket) => {
    const position = gridPosition(order.get(bucket.value) ?? 0);
    const status: NodeStatus =
      doneValue != null && bucket.value === doneValue
        ? 'done'
        : bucket.value === snapshot.highlight
          ? 'compare'
          : 'visited';
    return {
      id: `bucket-${bucket.value}`,
      // 值单独一行：前三字符以内能放进半径 26 的圆，次数放进 badge。
      label: String(bucket.value),
      x: position.x,
      y: position.y,
      radius: bucketRadius(bucket.value, bucket.count),
      badge: `×${bucket.count}`,
      sublabel: bucket.count >= threshold ? '达到多数门槛' : `已出现 ${bucket.count} 次`,
      status
    };
  });
}

/** 计数格半径按「值」与「×count」的字符宽度扩展，最长 -9999 也能放得下。 */
function bucketRadius(value: number, count: number): number {
  const chars = Math.max(String(value).length, `×${count}`.length);
  return Math.max(26, 10 + chars * 7);
}

function thresholdNode(nums: readonly number[], status: NodeStatus): CanvasNode {
  return laneNode(
    'threshold',
    thresholdOf(nums.length),
    THRESHOLD_POS,
    status,
    `多数门槛 ⌊n/2⌋+1，n = ${nums.length}`,
    30
  );
}

export type CountFrameExtra = {
  doneValue?: number | null;
  arrowText?: string;
  notes?: string[];
  /** 本步焦点是否落在当前槽位（计数更新步仍保留焦点） */
  focusSlot?: boolean;
};

export function countFrame(nums: readonly number[], snapshot: CountSnapshot, extra: CountFrameExtra = {}): CanvasFrame {
  const doneValue = extra.doneValue ?? null;
  const nodes: CanvasNode[] = [
    ...arrayNodes(nums, {
      current: extra.focusSlot === false ? null : snapshot.index,
      compare: doneValue == null ? undefined : undefined,
      visitedBefore: snapshot.index,
      doneValues: doneValue == null ? undefined : [doneValue]
    }),
    ...bucketNodes(nums, snapshot, doneValue),
    thresholdNode(nums, doneValue ? 'done' : 'visited')
  ];

  const highlight = doneValue ?? snapshot.highlight;
  const order = orderOfValues(nums);
  const arrows =
    extra.arrowText && highlight != null
      ? [
          slotArrow(
            `flow-a${snapshot.index}`,
            slotXOf(nums, snapshot.index),
            gridPosition(order.get(highlight) ?? 0),
            extra.arrowText,
            { kind: 'flow', curve: 20 }
          )
        ]
      : [];

  return {
    nodes,
    edges: [],
    arrows,
    labels: [
      {
        id: 'threshold-caption',
        targetId: 'threshold',
        text: '多数门槛',
        detail: '任何值达到它即可返回',
        position: 'top',
        variant: 'callout',
        tone: 'accent'
      }
    ],
    notes: extra.notes ?? [],
    metrics: [
      metricItem('已扫描', `${Math.min(snapshot.index + 1, nums.length)} / ${nums.length}`),
      metricItem('不同值', snapshot.buckets.length),
      metricItem('多数门槛', thresholdOf(nums.length))
    ]
  };
}

function slotXOf(nums: readonly number[], index: number): number {
  return arrayNodes(nums)[index]?.x ?? 0;
}
