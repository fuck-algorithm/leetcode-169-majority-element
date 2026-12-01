import type { CanvasArrow, CanvasFrame, CanvasLabel } from '../../../types';
import { arrayNodes, metricItem, slotArrow, thresholdOf } from './stage';
import { laneLabels, laneNodes, type ScanSnapshot } from './boyerLane';

/**
 * Boyer-Moore 的画布帧构造与扫描快照。
 * 快照在构建 steps 时一次算完，播放只重放快照（见 references/08 §0「重放快照」）。
 */

/** 本步在流程中的位置，决定槽位用什么状态表达。 */
export type StepPhase = 'init' | 'read' | 'gate' | 'set' | 'count' | 'compare' | 'verify' | 'return';

export type FrameExtra = {
  result?: number | null;
  arrow?: CanvasArrow;
  notes?: string[];
  visitedAll?: boolean;
  phase?: StepPhase;
  /** 需要额外用 compare 高亮的槽位（判断分支时标记当前比较对象） */
  compareIndex?: number | null;
  /** 判断步贴在当前槽位旁的“走哪条分支”标注 */
  branchCallout?: { text: string; detail: string };
};

function slotStatusFor(snapshot: ScanSnapshot, extra: FrameExtra): {
  current: number | null;
  compare: number | null;
  visitedBefore: number | undefined;
} {
  const visitedBefore = extra.visitedAll ? undefined : snapshot.index;
  if (extra.phase === 'gate') {
    // 判断步：当前元素与被比较的候选槽位同时高亮
    const candidateIndex = extra.compareIndex ?? snapshot.index;
    return { current: snapshot.index, compare: candidateIndex === snapshot.index ? null : candidateIndex, visitedBefore };
  }
  if (extra.phase === 'verify' || extra.phase === 'return') {
    return { current: null, compare: null, visitedBefore };
  }
  return { current: snapshot.index, compare: null, visitedBefore };
}

export function frameOf(nums: readonly number[], snapshot: ScanSnapshot, extra: FrameExtra = {}): CanvasFrame {
  const visitedBefore = extra.visitedAll ? nums.length : snapshot.index;
  const focus = slotStatusFor(snapshot, extra);
  const nodes = [
    ...arrayNodes(nums, {
      current: focus.current,
      compare: focus.compare,
      visitedBefore,
      doneValues: extra.result == null ? undefined : [extra.result]
    }),
    ...laneNodes(snapshot, extra.result ?? null)
  ];

  const arrows = extra.arrow
    ? [slotArrow(extra.arrow.id, extra.arrow.from.x, extra.arrow.to, extra.arrow.text ?? '', { kind: extra.arrow.kind, curve: extra.arrow.curve })]
    : [];

  const branchLabels: CanvasLabel[] =
    extra.branchCallout == null
      ? []
      : [
          {
            id: 'branch-caption',
            targetId: `a${snapshot.index}`,
            text: extra.branchCallout.text,
            detail: extra.branchCallout.detail,
            position: 'bottom',
            variant: 'pointer',
            tone: 'warning'
          }
        ];

  return {
    nodes,
    edges: [],
    arrows,
    labels: [...laneLabels(), ...branchLabels],
    notes: extra.notes ?? [],
    metrics: [
      metricItem('当前下标', Math.min(snapshot.index, nums.length - 1)),
      metricItem('count', snapshot.count),
      metricItem('多数门槛', thresholdOf(nums.length))
    ]
  };
}

/**
 * 扫描阶段的快照：count==0 取当前元素；同值 +1；异值 −1。
 * `previousCount` 记录处理前的票数，方便“判断”步展示未变化的状态。
 */
export function scanSnapshots(nums: readonly number[]): ScanSnapshot[] {
  const snapshots: ScanSnapshot[] = [];
  let candidate: number | null = null;
  let count = 0;

  nums.forEach((value, index) => {
    const previousCount = count;
    if (count === 0) {
      candidate = value;
      count = 1;
      snapshots.push({ index, candidate, count, previousCount, branch: 'empty', state: 'challenger' });
      return;
    }
    if (value === candidate) {
      count += 1;
      snapshots.push({ index, candidate, count, previousCount, branch: 'same', state: 'incumbent' });
      return;
    }
    count -= 1;
    snapshots.push({ index, candidate, count, previousCount, branch: 'different', state: 'incumbent' });
  });

  return snapshots;
}
