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
import { withIds, type StepDraft } from './ordering';
import {
  STAGE,
  arrayNodes,
  gridPosition,
  laneNode,
  metricItem,
  slotArrow,
  thresholdOf
} from './stage';

/**
 * 哈希计数：遍历时按值累加出现次数，任何值首次达到 ⌊n/2⌋+1 就可以立刻返回。
 * 计数格按“首次出现的先后”排布：新值只追加格子，已有格子的 id 与坐标都不变，
 * 这样 D3 能做出“格子落下”的入场，而不是整张计数表重排。
 */

const THRESHOLD_POS = { x: STAGE.laneX, y: STAGE.laneY1 };

type Bucket = { value: number; count: number };

type CountSnapshot = {
  index: number;
  buckets: Bucket[];
  highlight: number | null;
};

function orderOfValues(nums: readonly number[]): Map<number, number> {
  const order = new Map<number, number>();
  for (const value of nums) {
    if (!order.has(value)) {
      order.set(value, order.size);
    }
  }
  return order;
}

function bucketNodes(
  nums: readonly number[],
  snapshot: CountSnapshot,
  doneValue: number | null
): CanvasNode[] {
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
      label: `${bucket.value} × ${bucket.count}`,
      x: position.x,
      y: position.y,
      radius: 26,
      badge: `count ${bucket.count}`,
      sublabel: bucket.count >= threshold ? '达到多数门槛' : `已出现 ${bucket.count} 次`,
      status
    };
  });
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

function countFrame(
  nums: readonly number[],
  snapshot: CountSnapshot,
  extra: { doneValue?: number | null; arrowText?: string; notes?: string[] } = {}
): CanvasFrame {
  const doneValue = extra.doneValue ?? null;
  const nodes: CanvasNode[] = [
    ...arrayNodes(nums, {
      current: snapshot.index,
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
            arraySlotX(nums, snapshot.index),
            gridPosition(order.get(highlight) ?? 0),
            extra.arrowText,
            { kind: 'flow', curve: 20 }
          )
        ]
      : [];

  const labels: CanvasLabel[] = [
    {
      id: 'threshold-caption',
      targetId: 'threshold',
      text: '多数门槛',
      detail: '任何值达到它即可返回',
      position: 'top',
      variant: 'callout',
      tone: 'accent'
    }
  ];

  return {
    nodes,
    edges: [],
    arrows,
    labels,
    notes: extra.notes ?? [],
    metrics: [
      metricItem('已扫描', `${Math.min(snapshot.index + 1, nums.length)} / ${nums.length}`),
      metricItem('不同值', snapshot.buckets.length),
      metricItem('多数门槛', thresholdOf(nums.length))
    ]
  };
}

/** 数组槽位横坐标的轻量版：只算 x，不构造整个节点数组。 */
function arraySlotX(nums: readonly number[], index: number): number {
  const nodes = arrayNodes(nums);
  return nodes[index]?.x ?? 0;
}

export function buildHashCount(options: SolutionBuildOptions): SolutionDefinition {
  const defaultNums = parseNumbers(options.samples[0]?.value ?? '[]');
  return {
    id: 'hash-count',
    name: '哈希计数',
    thought:
      '用哈希表记录每个值出现的次数，一边遍历一边更新。' +
      '多数元素的门槛是 ⌊n/2⌋+1，任何值的计数一旦达到门槛就可以直接返回，' +
      '不必扫描完整个数组。时间 O(n)，空间 O(不同值的个数)。',
    samples: options.samples,
    validateInput: options.validateInput,
    generateRandom: options.generateRandom,
    codes: fourLanguageCodes({
      java: `class Solution {
    // anchor:init
    public int majorityElement(int[] nums) {
        Map<Integer, Integer> freq = new HashMap<>();
        int target = nums.length / 2 + 1;
        // anchor:loop
        for (int x : nums) {
            // anchor:count
            int next = freq.getOrDefault(x, 0) + 1;
            freq.put(x, next);
            // anchor:hit
            if (next >= target) return x;
        }
        // anchor:return
        return -1;
    }
}`,
      python: `class Solution:
    # anchor:init
    def majorityElement(self, nums: List[int]) -> int:
        freq = {}
        target = len(nums) // 2 + 1
        # anchor:loop
        for x in nums:
            # anchor:count
            freq[x] = freq.get(x, 0) + 1
            # anchor:hit
            if freq[x] >= target:
                return x
        # anchor:return
        return -1`,
      go: `func majorityElement(nums []int) int {
	// anchor:init
	freq := map[int]int{}
	target := len(nums)/2 + 1
	// anchor:loop
	for _, x := range nums {
		// anchor:count
		freq[x]++
		// anchor:hit
		if freq[x] >= target {
			return x
		}
	}
	// anchor:return
	return -1
}`,
      javascript: `function majorityElement(nums) {
  // anchor:init
  const freq = new Map();
  const target = Math.floor(nums.length / 2) + 1;
  // anchor:loop
  for (const x of nums) {
    // anchor:count
    const next = (freq.get(x) ?? 0) + 1;
    freq.set(x, next);
    // anchor:hit
    if (next >= target) return x;
  }
  // anchor:return
  return -1;
}`
    }),
    steps: hashCountSteps(defaultNums),
    stepsFor: (parsed) => hashCountSteps(toNumbers(parsed))
  };
}

export function hashCountSteps(nums: readonly number[]): AlgorithmStep[] {
  const result = majorityOf(nums);
  const target = thresholdOf(nums.length);

  const snapshots: CountSnapshot[] = [];
  const buckets = new Map<number, number>();
  let hitIndex: number | null = null;

  nums.forEach((value, index) => {
    buckets.set(value, (buckets.get(value) ?? 0) + 1);
    if (hitIndex == null && (buckets.get(value) ?? 0) >= target) {
      hitIndex = index;
    }
    snapshots.push({
      index,
      highlight: value,
      buckets: [...buckets.entries()].map(([bucketValue, count]) => ({ value: bucketValue, count }))
    });
  });

  // 达到门槛后不再扫描：截断快照，用实际命中的位置收尾。
  const scanUntil = hitIndex ?? nums.length - 1;
  const visible = snapshots.slice(0, scanUntil + 1);
  const drafts: StepDraft[] = [];

  drafts.push({
    title: '初始化',
    description: `建立空计数表；多数门槛是 ${target}，即计数要超过 ⌊n/2⌋。`,
    narration: `按值分类计数，任何计数达到 ${target} 就说明找到了多数元素，可以立刻返回。`,
    operation: 'init',
    binding: { anchorIds: ['init'], variables: { target, n: nums.length } },
    frame: countFrame(nums, { index: 0, buckets: [], highlight: null }, {
      notes: ['计数表为空']
    })
  });

  visible.forEach((snapshot) => {
    const value = nums[snapshot.index];
    const count = bucketsCount(snapshot, value);
    const isHit = hitIndex != null && snapshot.index >= hitIndex;
    const firstTime = count === 1;
    drafts.push({
      title: `读取 nums[${snapshot.index}] = ${value}`,
      description: isHit
        ? `${value} 的计数达到 ${target}，超过了 ⌊n/2⌋，它就是多数元素。`
        : `遇到 ${value}，它的计数变成 ${count}。`,
      narration: isHit
        ? `${value} 的计数达到 ${target}，已经超过 ⌊n/2⌋，可以提前结束扫描直接返回。`
        : firstTime
          ? `${value} 是第一次出现，计数表里为它新开一格，计数记为 1。`
          : `${value} 又出现一次，已有格子的计数从 ${count - 1} 更新为 ${count}，格子位置保持不变。`,
      operation: isHit ? 'match' : 'read',
      binding: {
        anchorIds: isHit ? ['loop', 'count', 'hit'] : ['loop', 'count'],
        variables: { i: snapshot.index, x: value, count: count, target }
      },
      frame: countFrame(nums, snapshot, {
        doneValue: isHit ? value : null,
        arrowText: `${value} 计数 → ${count}`,
        notes: isHit ? ['达到门槛，提前返回'] : firstTime ? ['新值：新增计数格'] : ['已有格子计数加一']
      })
    });
  });

  const lastSnapshot = visible[visible.length - 1] ?? { index: 0, buckets: [], highlight: null };
  drafts.push({
    title: result == null ? '不存在多数元素' : `返回 ${result}`,
    description:
      result == null
        ? '扫描完整个数组仍没有值达到门槛，返回 -1。'
        : `${result} 的计数超过 ⌊n/2⌋，它就是多数元素。`,
    narration:
      result == null
        ? '所有值的计数都没超过 ⌊n/2⌋，输入不满足题目保证，返回 -1。'
        : `计数表里 ${result} 已超过门槛，把它的计数格与数组中的同值槽位一起标为答案。`,
    operation: 'return',
    binding: { anchorIds: ['return'], variables: { result, target } },
    frame: countFrame(nums, lastSnapshot, {
      doneValue: result,
      notes: result == null ? ['未找到多数元素'] : [`${result} 计数超过门槛`]
    })
  });

  return withIds(drafts);
}

function bucketsCount(snapshot: CountSnapshot, value: number): number {
  return snapshot.buckets.find((bucket) => bucket.value === value)?.count ?? 0;
}
