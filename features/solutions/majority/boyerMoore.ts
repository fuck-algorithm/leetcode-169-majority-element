import type { SolutionDefinition } from '../../../types';
import type { SolutionBuildOptions } from '../solutionRegistry';
import { fourLanguageCodes } from '../codeArtifacts';
import { toNumbers, parseNumbers } from './input';
import { boyerSteps } from './boyerSteps';


export { boyerSteps } from './boyerSteps';

/**
 * Boyer-Moore 投票：候选 candidate + 票数 count，O(n) 时间、O(1) 空间。
 *
 * 分镜规则见 boyerSteps.ts：每个元素拆成「读取 → 判断 → 执行」三步，
 * 末尾再走二次校验（verify）与返回（return）。
 */

export function buildBoyerMoore(options: SolutionBuildOptions): SolutionDefinition {
  const defaultNums = parseNumbers(options.samples[0]?.value ?? '[]');
  return {
    id: 'boyer-moore',
    name: 'Boyer-Moore 投票',
    thought:
      '把多数元素记 +1、其它元素记 −1：维护候选 candidate 与票数 count，同值加票、异值减票，' +
      '票数归零就把当前元素设为新候选。因为多数元素超过总数一半，彼此抵消后仍然会剩到最后；' +
      '最后再扫一遍确认。时间 O(n)，空间 O(1)，是本题最优解。',
    samples: options.samples,
    validateInput: options.validateInput,
    generateRandom: options.generateRandom,
    codes: fourLanguageCodes({
      java: `class Solution {
    // anchor:init
    public int majorityElement(int[] nums) {
        int candidate = 0, count = 0;
        // anchor:loop
        for (int x : nums) {
            // anchor:gate
            if (count == 0) {
                // anchor:set
                candidate = x; count = 1;
            // anchor:vote
            } else if (x == candidate) count++;
            // anchor:challenge
            else count--;
        }
        // anchor:verify
        int total = 0;
        for (int x : nums) if (x == candidate) total++;
        // anchor:return
        return total > nums.length / 2 ? candidate : -1;
    }
}`,
      python: `class Solution:
    # anchor:init
    def majorityElement(self, nums: List[int]) -> int:
        candidate, count = 0, 0
        # anchor:loop
        for x in nums:
            # anchor:gate
            if count == 0:
                # anchor:set
                candidate, count = x, 1
            # anchor:vote
            elif x == candidate:
                count += 1
            # anchor:challenge
            else:
                count -= 1
        # anchor:verify
        total = sum(1 for x in nums if x == candidate)
        # anchor:return
        return candidate if total > len(nums) // 2 else -1`,
      go: `func majorityElement(nums []int) int {
	// anchor:init
	candidate, count := 0, 0
	// anchor:loop
	for _, x := range nums {
		// anchor:gate
		if count == 0 {
			// anchor:set
			candidate, count = x, 1
		} else if x == candidate {
			// anchor:vote
			count++
		} else {
			// anchor:challenge
			count--
		}
	}
	// anchor:verify
	total := 0
	for _, x := range nums {
		if x == candidate {
			total++
		}
	}
	// anchor:return
	if total > len(nums)/2 {
		return candidate
	}
	return -1
}`,
      javascript: `function majorityElement(nums) {
  // anchor:init
  let candidate = 0;
  let count = 0;
  // anchor:loop
  for (const x of nums) {
    // anchor:gate
    if (count === 0) {
      // anchor:set
      candidate = x;
      count = 1;
    } else if (x === candidate) {
      // anchor:vote
      count += 1;
    } else {
      // anchor:challenge
      count -= 1;
    }
  }
  // anchor:verify
  const total = nums.filter((x) => x === candidate).length;
  // anchor:return
  return total > nums.length / 2 ? candidate : -1;
}`
    }),
    steps: boyerSteps(defaultNums),
    stepsFor: (parsed: unknown) => boyerSteps(toNumbers(parsed))
  };
}

