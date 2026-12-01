import type {
  AlgorithmStep,
  CanvasFrame,
  CanvasLabel,
  CanvasNode,
  NodeStatus,
  SolutionDefinition
} from '../../../types';
import type { SolutionBuildOptions } from '../solutionRegistry';
import { fourLanguageCodes } from '../codeArtifacts';
import { majorityOf, toNumbers, parseNumbers } from './input';
import { bubbleSwaps, ranksAfterSwaps, withIds, type StepDraft } from './ordering';
import {
  STAGE,
  arrayGeometry,
  laneNode,
  metricItem,
  slotX,
  thresholdOf
} from './stage';

/**
 * 排序取中位数：多数元素覆盖超过 n/2 个槽位，升序排列后必然覆盖下标 ⌊n/2⌋。
 * 画面用冒泡排序展示：元素 ID 由原始下标决定、坐标由名次决定，观众看到的是“换位”。
 */

const MEDIAN_POS = { x: STAGE.laneX, y: STAGE.laneY2 };
const RESULT_POS = { x: STAGE.laneX, y: STAGE.laneY3 };

type RankedFocus = {
  swap?: { left: number; right: number };
  medianRank?: number;
  doneValues?: readonly number[];
};

function rankedFrame(
  nums: readonly number[],
  ranks: ReturnType<typeof ranksAfterSwaps>,
  focus: RankedFocus = {},
  extra: { result?: number | null; notes?: string[]; swapsDone?: number } = {}
): CanvasFrame {
  const { radius } = arrayGeometry(nums.length);
  const medianRank = Math.floor(nums.length / 2);
  const nodes: CanvasNode[] = ranks.map((slot) => {
    let status: NodeStatus = 'idle';
    if (focus.swap && (slot.originalIndex === focus.swap.left || slot.originalIndex === focus.swap.right)) {
      status = 'compare';
    } else if (focus.doneValues?.includes(slot.value)) {
      status = 'done';
    } else if (slot.rank === medianRank && focus.medianRank != null) {
      status = 'path';
    } else if (slot.rank !== slot.originalIndex) {
      status = 'visited';
    }
    return {
      id: `a${slot.originalIndex}`,
      label: String(slot.value),
      x: slotX(slot.rank, nums.length),
      y: STAGE.arrayY,
      radius,
      badge: `名次 ${slot.rank}`,
      sublabel: `原下标 ${slot.originalIndex}`,
      status
    };
  });

  const laneNodes: CanvasNode[] = [
    laneNode('median', medianRank, MEDIAN_POS, 'visited', `中点 ⌊n/2⌋ = ${medianRank}`, 28),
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

export function buildSortMedian(options: SolutionBuildOptions): SolutionDefinition {
  const defaultNums = parseNumbers(options.samples[0]?.value ?? '[]');
  return {
    id: 'sort-median',
    name: '排序取中位数',
    thought:
      '多数元素出现次数超过 n/2，排序后它必然覆盖数组正中间的位置。' +
      '因此把数组升序排序，直接返回下标 ⌊n/2⌋ 的值即可。' +
      '时间 O(n log n)、空间 O(1)（原地排序）；代码最短，但常数比投票法大。',
    samples: options.samples,
    validateInput: options.validateInput,
    generateRandom: options.generateRandom,
    codes: fourLanguageCodes({
      java: `class Solution {
    // anchor:init
    public int majorityElement(int[] nums) {
        Arrays.sort(nums);
        // anchor:median
        int mid = nums.length / 2;
        // anchor:return
        return nums[mid];
    }
}`,
      python: `class Solution:
    # anchor:init
    def majorityElement(self, nums: List[int]) -> int:
        nums.sort()
        # anchor:median
        mid = len(nums) // 2
        # anchor:return
        return nums[mid]`,
      go: `func majorityElement(nums []int) int {
	// anchor:init
	sort.Ints(nums)
	// anchor:median
	mid := len(nums) / 2
	// anchor:return
	return nums[mid]
}`,
      javascript: `function majorityElement(nums) {
  // anchor:init
  nums.sort((a, b) => a - b);
  // anchor:median
  const mid = Math.floor(nums.length / 2);
  // anchor:return
  return nums[mid];
}`
    }),
    steps: sortSteps(defaultNums),
    stepsFor: (parsed) => sortSteps(toNumbers(parsed))
  };
}

export function sortSteps(nums: readonly number[]): AlgorithmStep[] {
  const swaps = bubbleSwaps(nums);
  const result = majorityOf(nums);
  const medianRank = Math.floor(nums.length / 2);
  const drafts: StepDraft[] = [];

  drafts.push({
    title: '初始化',
    description: `数组共 ${nums.length} 个元素，目标是升序排列后取下标 ${medianRank} 的值。`,
    narration: '排序后相同值聚在一起；多数元素占了一半以上，必然覆盖中点，所以中点值就是答案。',
    operation: 'init',
    binding: { anchorIds: ['init'], variables: { n: nums.length, mid: medianRank } },
    frame: rankedFrame(nums, ranksAfterSwaps(nums, swaps, 0), {}, { notes: ['原始顺序'] })
  });

  // 交换步骤过多时按节奏抽取：保证最多展示 10 步交换，其余合并到下一帧。
  const stride = Math.max(1, Math.ceil(swaps.length / 10));
  for (let completed = stride; completed <= swaps.length; completed += stride) {
    const applied = Math.min(completed, swaps.length);
    const swap = swaps[applied - 1];
    const leftValue = nums[swap.left];
    const rightValue = nums[swap.right];
    drafts.push({
      title: `交换 ${leftValue} 与 ${rightValue}`,
      description: `${leftValue} > ${rightValue}，交换位置让较大的值往后挪。`,
      narration: `${leftValue} 比 ${rightValue} 大，交换后 ${rightValue} 前移一位；冒泡每一轮只做一次相邻比较与交换。`,
      operation: 'swap',
      binding: { anchorIds: ['init'], variables: { left: leftValue, right: rightValue, 已交换: applied } },
      frame: rankedFrame(nums, ranksAfterSwaps(nums, swaps, applied), { swap }, {
        swapsDone: applied,
        notes: [`已完成 ${applied} / ${swaps.length} 次交换`]
      })
    });
  }

  const sorted = ranksAfterSwaps(nums, swaps, swaps.length);
  drafts.push({
    title: '定位中点',
    description: `排序完成，取下标 ${medianRank} 的值作为答案。`,
    narration: `数组已升序，多数元素覆盖一半以上槽位，中间位置 ${medianRank} 一定被它占据。`,
    operation: 'compare',
    binding: { anchorIds: ['median'], variables: { mid: medianRank } },
    frame: rankedFrame(nums, sorted, { medianRank }, { swapsDone: swaps.length, notes: ['升序排列完成'] })
  });

  drafts.push({
    title: result == null ? '不存在多数元素' : `返回 ${result}`,
    description:
      result == null
        ? `下标 ${medianRank} 的值不满足多数条件，返回 -1。`
        : `下标 ${medianRank} 的值是 ${result}，它出现次数超过 n/2。`,
    narration:
      result == null
        ? '中点值没有超过一半的出现次数，输入不满足题目保证，返回 -1。'
        : `排序后中间位置是 ${result}，所有同值元素连成一片，覆盖超过一半的槽位。`,
    operation: 'return',
    binding: { anchorIds: ['return'], variables: { result, mid: medianRank } },
    frame: rankedFrame(nums, sorted, { medianRank, doneValues: result == null ? [] : [result] }, {
      result,
      swapsDone: swaps.length,
      notes: result == null ? ['未找到多数元素'] : [`${result} 覆盖中点`]
    })
  });

  return withIds(drafts);
}

