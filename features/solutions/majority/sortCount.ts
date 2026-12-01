import type { AlgorithmStep, SolutionDefinition } from '../../../types';
import type { SolutionBuildOptions } from '../solutionRegistry';
import { fourLanguageCodes } from '../codeArtifacts';
import { majorityOf, toNumbers, parseNumbers } from './input';
import { ranksAfterSwaps, withIds, type StepDraft, type Swap } from './ordering';
import { rankedFrame } from './sortFrames';

/**
 * 排序取中位数：多数元素覆盖超过 n/2 个槽位，升序排列后必然覆盖下标 ⌊n/2⌋。
 *
 * 用冒泡排序展示，每次相邻比较拆成两步：
 *   1) compare  比较相邻两个元素
 *   2) swap     逆序 → 交换；顺序正确 → 不动（keep，专为教学保留一步）
 * 末尾两步：定位中点（compare → path）、返回答案（return）。
 */

type CompareOutcome = { left: number; right: number; swapped: boolean };

/** 冒泡排序的逐步轨迹：记录每次相邻比较，包含“顺序正确、未交换”的情况。 */
function bubbleCompareTrace(nums: readonly number[]): CompareOutcome[] {
  const trace: CompareOutcome[] = [];
  const values = [...nums];
  const ids = nums.map((_, index) => index);

  for (let round = 0; round < values.length; round += 1) {
    let swappedInRound = false;
    for (let i = 1; i < values.length - round; i += 1) {
      const leftId = ids[i - 1];
      const rightId = ids[i];
      if (values[i - 1] > values[i]) {
        [values[i - 1], values[i]] = [values[i], values[i - 1]];
        [ids[i - 1], ids[i]] = [ids[i], ids[i - 1]];
        trace.push({ left: leftId, right: rightId, swapped: true });
        swappedInRound = true;
      } else {
        trace.push({ left: leftId, right: rightId, swapped: false });
      }
    }
    if (!swappedInRound) {
      break;
    }
  }

  return trace;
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
    stepsFor: (parsed: unknown) => sortSteps(toNumbers(parsed))
  };
}

export function sortSteps(nums: readonly number[]): AlgorithmStep[] {
  const trace = bubbleCompareTrace(nums);
  const result = majorityOf(nums);
  const medianRank = Math.floor(nums.length / 2);
  const drafts: StepDraft[] = [];

  /** 前 `compareCount` 次比较完成后（按实际交换次数）重建名次视图。 */
  const ranksAt = (compareCount: number) => {
    const swaps: Swap[] = [];
    for (let i = 0; i < compareCount && i < trace.length; i += 1) {
      if (trace[i].swapped) {
        swaps.push({ left: trace[i].left, right: trace[i].right });
      }
    }
    return { ranks: ranksAfterSwaps(nums, swaps, swaps.length), swapsDone: swaps.length };
  };

  const totalSwaps = trace.filter((item) => item.swapped).length;

  drafts.push({
    title: '初始化',
    description: `数组共 ${nums.length} 个元素，目标是升序排列后取下标 ${medianRank} 的值。`,
    narration: `排序后相同值会聚在一起；多数元素占了一半以上，必然覆盖中点，所以中点值就是答案。先把原数组摆出来。`,
    operation: 'init',
    binding: { anchorIds: ['init'], variables: { n: nums.length, mid: medianRank } },
    frame: rankedFrame(nums, ranksAt(0).ranks, {}, { notes: ['原始顺序'] })
  });

  // 比较次数过多时抽样：保证最多展示 10 组比较，避免 40+ 步。
  const stride = Math.max(1, Math.ceil(trace.length / 10));
  for (let index = 0; index < trace.length; index += stride) {
    const outcome = trace[index];
    const beforeState = ranksAt(index);
    const afterState = ranksAt(index + 1);
    const leftValue = nums[outcome.left];
    const rightValue = nums[outcome.right];
    const step = index + 1;

    drafts.push({
      title: `第 ${step} 步 · 比较 ${leftValue} 与 ${rightValue}`,
      description: outcome.swapped
        ? `比较相邻的 ${leftValue} 与 ${rightValue}：${leftValue} > ${rightValue}，逆序，需要交换。`
        : `比较相邻的 ${leftValue} 与 ${rightValue}：${leftValue} ≤ ${rightValue}，顺序正确，不用交换。`,
      narration: outcome.swapped
        ? `第 ${step} 次比较：${leftValue} > ${rightValue}，这一对逆序；下一步把它们交换，让小的往左、大的往右。`
        : `第 ${step} 次比较：${leftValue} ≤ ${rightValue}，这一对已经有序，下一步只需确认保持不动。`,
      operation: 'compare',
      binding: {
        anchorIds: ['init'],
        variables: { left: leftValue, right: rightValue, 第几次比较: step }
      },
      frame: rankedFrame(nums, beforeState.ranks, { compare: outcome }, {
        swapsDone: beforeState.swapsDone,
        notes: [outcome.swapped ? '逆序 → 待交换' : '顺序正确 → 不动']
      })
    });

    if (outcome.swapped) {
      drafts.push({
        title: `第 ${step} 步 · 交换 ${leftValue} 与 ${rightValue}`,
        description: `把 ${leftValue} 与 ${rightValue} 交换位置，完成第 ${afterState.swapsDone} 次交换。`,
        narration: `交换后 ${rightValue} 前移一位、${leftValue} 后移一位（第 ${afterState.swapsDone} 次交换）；两个元素换了槽位但 id 不变，看到的是平滑平移。`,
        operation: 'swap',
        binding: {
          anchorIds: ['init'],
          variables: { left: leftValue, right: rightValue, 已交换: afterState.swapsDone }
        },
        frame: rankedFrame(nums, afterState.ranks, { swap: outcome }, {
          swapsDone: afterState.swapsDone,
          notes: [`已完成 ${afterState.swapsDone} / ${totalSwaps} 次交换`]
        })
      });
    } else {
      drafts.push({
        title: `第 ${step} 步 · 顺序正确，不动`,
        description: `这一对无需交换，指针直接右移看下一对；已交换次数仍是 ${afterState.swapsDone}。`,
        narration: `第 ${step} 次比较判定有序，${leftValue} 与 ${rightValue} 原地不动；已交换次数仍是 ${afterState.swapsDone}。`,
        operation: 'keep',
        binding: {
          anchorIds: ['init'],
          variables: { left: leftValue, right: rightValue, 已交换: afterState.swapsDone }
        },
        frame: rankedFrame(nums, afterState.ranks, { compare: outcome }, {
          swapsDone: afterState.swapsDone,
          notes: ['顺序正确 → 跳过交换']
        })
      });
    }
  }

  const sorted = ranksAt(trace.length).ranks;
  drafts.push({
    title: '定位中点',
    description: `排序完成，取下标 ${medianRank} 的值作为答案。`,
    narration: `数组已经升序，多数元素覆盖一半以上的槽位，中间位置 ${medianRank} 一定被它占据；先把这个中位槽位点亮。`,
    operation: 'visit',
    binding: {
      anchorIds: ['median'],
      variables: { mid: medianRank, 中位值: sorted.find((slot) => slot.rank === medianRank)?.value ?? '?' }
    },
    frame: rankedFrame(nums, sorted, { medianRank }, { swapsDone: totalSwaps, notes: ['升序排列完成', '点亮中位槽位'] })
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
        : `排序后中间位置是 ${result}，把数组里所有同值槽位一起标成结果，答案就是它。`,
    operation: 'return',
    binding: { anchorIds: ['return'], variables: { result, mid: medianRank } },
    frame: rankedFrame(nums, sorted, { medianRank, doneValues: result == null ? [] : [result] }, {
      result,
      swapsDone: totalSwaps,
      notes: result == null ? ['未找到多数元素'] : [`${result} 覆盖中点`]
    })
  });

  return withIds(drafts);
}
