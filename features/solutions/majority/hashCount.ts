import type { AlgorithmStep, SolutionDefinition } from '../../../types';
import type { SolutionBuildOptions } from '../solutionRegistry';
import { fourLanguageCodes } from '../codeArtifacts';
import { majorityOf, toNumbers, parseNumbers } from './input';
import { withIds, type StepDraft } from './ordering';
import { countFrame, orderOfValues, type CountSnapshot } from './hashFrames';
import { thresholdOf } from './stage';

/**
 * 哈希计数：遍历时按值累加出现次数，任何值首次达到 ⌊n/2⌋+1 就可以立刻返回。
 *
 * 每个元素拆成三步、一步一个语义动作：
 *   1) read   读入 nums[i]
 *   2) count  计数表 +1（新值新开一格，旧值原地 +1）
 *   3) gate   检查是否达到多数门槛（达到则为 verify，随后 return）
 */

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
    stepsFor: (parsed: unknown) => hashCountSteps(toNumbers(parsed))
  };
}

export function hashCountSteps(nums: readonly number[]): AlgorithmStep[] {
  const result = majorityOf(nums);
  const target = thresholdOf(nums.length);
  const firstSeen = orderOfValues(nums);
  const drafts: StepDraft[] = [];

  // 预计算快照：每读一个值就把计数表拍一张照，并记录首次达到门槛的位置。
  const snapshots: CountSnapshot[] = [];
  const counts = new Map<number, number>();
  let hitIndex: number | null = null;

  nums.forEach((value, index) => {
    counts.set(value, (counts.get(value) ?? 0) + 1);
    if (hitIndex == null && (counts.get(value) ?? 0) >= target) {
      hitIndex = index;
    }
    snapshots.push({
      index,
      highlight: value,
      buckets: [...counts.entries()].map(([bucketValue, count]) => ({ value: bucketValue, count }))
    });
  });

  // 门槛命中后不再扫描：截断快照，用实际命中的位置收尾。
  const scanUntil = hitIndex ?? nums.length - 1;
  const visible = snapshots.slice(0, scanUntil + 1);
  const emptySnapshot: CountSnapshot = { index: 0, buckets: [], highlight: null };

  drafts.push({
    title: '初始化',
    description: `建立空计数表；多数门槛是 ${target}，即计数要超过 ⌊n/2⌋。`,
    narration: `计数表先空着；任何值的累计次数只要到 ${target}，就能断定它是多数元素，可以立刻结束。`,
    operation: 'init',
    binding: { anchorIds: ['init'], variables: { target, n: nums.length } },
    frame: countFrame(nums, emptySnapshot, { notes: ['计数表为空'] })
  });

  visible.forEach((snapshot, offset) => {
    const value = nums[snapshot.index];
    const step = offset + 1;
    const before = countBefore(snapshots, snapshot.index, value);
    const after = countIn(snapshot, value);
    const isFresh = before === 0 && firstSeen.has(value);
    const isHit = hitIndex === snapshot.index;

    // ① 读取：槽位亮起，计数表维持“加一之前”的状态
    drafts.push({
      title: `第 ${step} 步 · 读取 nums[${snapshot.index}]`,
      description: isFresh
        ? `读入 nums[${snapshot.index}] = ${value}；计数表里还没有它。`
        : `读入 nums[${snapshot.index}] = ${value}；计数表里它已出现 ${before} 次。`,
      narration: `先把下标 ${snapshot.index} 的值 ${value} 取到手，此时计数表还保持上一步的样子。`,
      operation: 'read',
      binding: { anchorIds: ['loop'], variables: { i: snapshot.index, x: value, before } },
      frame: countFrame(nums, readSnapshot(snapshot, value, isFresh), { notes: [`x = ${value}`] })
    });

    // ② 计数：新值新开一格 / 旧值原地 +1
    drafts.push({
      title: `第 ${step} 步 · ${isFresh ? '新开计数格' : '计数 +1'}：${value} × ${after}`,
      description: isFresh
        ? `${value} 第一次出现，为它新开一格，count = 1。`
        : `${value} 再出现一次，格子里 count 从 ${before} 改成 ${after}，格子位置不动。`,
      narration: isFresh
        ? `${value} 之前没出现过，于是新开一个计数格，把它的次数记成 1。`
        : `${value} 已经有格子了，直接在原地把次数从 ${before} 改成 ${after}；格子位置保持不变。`,
      operation: 'count',
      binding: { anchorIds: ['count'], variables: { i: snapshot.index, x: value, before, after } },
      frame: countFrame(nums, snapshot, {
        arrowText: `${value} 计数 ${after}`,
        notes: [isFresh ? '新值：新增计数格' : '旧值：原地 +1']
      })
    });

    // ③ 判断：是否达到多数门槛
    drafts.push({
      title: `第 ${step} 步 · 判断 ${value} 是否达到门槛 ${target}`,
      description: isHit
        ? `${value} 的 count = ${after}，达到门槛 ${target}，可以直接返回。`
        : `${value} 的 count = ${after}，还差 ${target - after} 次才到门槛，继续读下一个。`,
      narration: isHit
        ? `${after} ≥ ${target} 已经超过 ⌊n/2⌋，${value} 就是多数元素，不用再看完剩下的元素。`
        : `${after} 还没到 ${target}，${value} 目前还不够格，只能继续往后扫。`,
      operation: isHit ? 'verify' : 'gate',
      binding: {
        anchorIds: isHit ? ['count', 'hit'] : ['count', 'hit'],
        variables: { i: snapshot.index, x: value, count: after, target }
      },
      frame: countFrame(nums, snapshot, {
        focusSlot: false,
        arrowText: `${value}：${after} / ${target}`,
        notes: [isHit ? '达到门槛，提前返回' : `距门槛还差 ${target - after} 次`]
      })
    });
  });

  const lastSnapshot = visible[visible.length - 1] ?? emptySnapshot;
  drafts.push({
    title: result == null ? '不存在多数元素' : `返回 ${result}`,
    description:
      result == null
        ? '扫描完整个数组仍没有值达到门槛，返回 -1。'
        : `${result} 的计数超过 ⌊n/2⌋，它就是多数元素。`,
    narration:
      result == null
        ? '所有值的计数都没超过 ⌊n/2⌋，输入不满足题目保证，返回 -1。'
        : `计数表里 ${result} 已经到 ${target}，把它和数组里所有同值槽位一起标成答案。`,
    operation: 'return',
    binding: { anchorIds: ['return'], variables: { result, target, 命中下标: hitIndex ?? '无' } },
    frame: countFrame(nums, lastSnapshot, {
      doneValue: result,
      notes: result == null ? ['未找到多数元素'] : [`${result} 达到门槛 ${target}`]
    })
  });

  return withIds(drafts);
}

/** 处理第 index 个元素之前，value 在表里的次数。 */
function countBefore(snapshots: readonly CountSnapshot[], index: number, value: number): number {
  if (index === 0) {
    return 0;
  }
  return countIn(snapshots[index - 1], value);
}

function countIn(snapshot: CountSnapshot, value: number): number {
  return snapshot.buckets.find((bucket) => bucket.value === value)?.count ?? 0;
}

/** 读取步要展示“加一之前”的表：当前值的格子回退一格，新值则先不出现。 */
function readSnapshot(snapshot: CountSnapshot, value: number, isFresh: boolean): CountSnapshot {
  if (isFresh) {
    return {
      ...snapshot,
      buckets: snapshot.buckets.filter((bucket) => bucket.value !== value)
    };
  }
  return {
    ...snapshot,
    buckets: snapshot.buckets.map((bucket) =>
      bucket.value === value ? { ...bucket, count: Math.max(bucket.count - 1, 0) } : bucket
    )
  };
}
