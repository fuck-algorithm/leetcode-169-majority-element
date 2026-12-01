import type { CanvasFrame, CanvasLabel, CanvasNode, NodeStatus } from '../../../types';
import { arrayGeometry, laneNode, metricItem, slotX, thresholdOf, STAGE } from './stage';
import type { OrderedSlot } from './ordering';

/**
 * 排序解法的画布帧：元素 id 由原始下标决定，横坐标由“升序名次”决定。
 * 交换时同一 DOM 走 transform 平移到新槽位，观众看到的是换位而不是重建。
 */

const MEDIAN_POS = { x: STAGE.laneX, y: STAGE.laneY2 };
const RESULT_POS = { x: STAGE.laneX, y: STAGE.laneY3 };

export type RankedFocus = {
  /** 正在比较/交换的一对（原始下标） */
  compare?: { left: number; right: number; swapped?: boolean };
  swap?: { left: number; right: number };
  /** keep 步：这一对已判定有序，画成已检查而非高亮 */
  settled?: boolean;
  medianRank?: number;
  doneValues?: readonly number[];
};

export type RankedFrameExtra = {
  result?: number | null;
  notes?: string[];
  swapsDone?: number;
};

export function rankedFrame(
  nums: readonly number[],
  ranks: readonly OrderedSlot[],
  focus: RankedFocus = {},
  extra: RankedFrameExtra = {}
): CanvasFrame {
  const { radius } = arrayGeometry(nums.length);
  const medianRank = Math.floor(nums.length / 2);
  const pair = focus.compare ?? focus.swap;

  const nodes: CanvasNode[] = ranks.map((slot) => {
    let status: NodeStatus = 'idle';
    if (pair && (slot.originalIndex === pair.left || slot.originalIndex === pair.right)) {
      status = focus.settled ? 'visited' : 'compare';
    } else if (focus.doneValues?.includes(slot.value)) {
      status = 'done';
    } else if (focus.medianRank != null && slot.rank === medianRank) {
      status = 'path';
    } else if (extra.swapsDone) {
      status = 'visited';
    }
    const swapped = pair && slot.originalIndex === pair.left ? '←' : pair && slot.originalIndex === pair.right ? '→' : '';
    return {
      id: `a${slot.originalIndex}`,
      label: String(slot.value),
      x: slotX(slot.rank, nums.length),
      y: STAGE.arrayY,
      radius,
      badge: `名次 ${slot.rank}${swapped}`,
      sublabel: `原下标 ${slot.originalIndex}`,
      status
    };
  });

  const laneNodes: CanvasNode[] = [
    laneNode('median', medianRank, MEDIAN_POS, focus.medianRank != null ? 'path' : 'visited', `中点 ⌊n/2⌋ = ${medianRank}`, 28),
    laneNode(
      'result',
      extra.result == null ? '?' : extra.result,
      RESULT_POS,
      extra.result == null ? 'idle' : 'done',
      extra.result == null ? '排序后取中间值' : '排序后落在中点',
      30
    )
  ];

  const labels: CanvasLabel[] = [
    {
      id: 'median-caption',
      targetId: 'median',
      text: '中位下标',
      detail: '多数元素必然覆盖这里',
      position: 'top',
      variant: 'callout',
      tone: 'accent'
    },
    {
      id: 'result-caption',
      targetId: 'result',
      text: '答案',
      detail: '排序后下标 n/2 的值',
      position: 'right',
      variant: 'callout',
      tone: 'neutral'
    }
  ];

  return {
    nodes: [...nodes, ...laneNodes],
    edges: [],
    arrows: [],
    labels,
    notes: extra.notes ?? [],
    metrics: [
      metricItem('元素', nums.length),
      metricItem('已完成交换', extra.swapsDone ?? 0),
      metricItem('多数门槛', thresholdOf(nums.length))
    ]
  };
}
