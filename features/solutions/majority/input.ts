import type { InputSample, InputValidationResult } from '../../../types';

/** 演示版限制：动画舞台最多 16 个元素，避免节点挤成一团。 */
export const MAX_DEMO_LENGTH = 16;
export const MAX_ABS_VALUE = 9999;

export const SAMPLE_INPUTS: InputSample[] = [
  { id: 's1', label: '样例1 [3,2,3]', value: '[3,2,3]' },
  { id: 's2', label: '样例2 [2,2,1,1,1,2,2]', value: '[2,2,1,1,1,2,2]' }
];

export const DEFAULT_NUMS: number[] = [2, 2, 1, 1, 1, 2, 2];

/**
 * Boyer-Moore 投票选出候选后再数一次票来确认；
 * 没有出现次数超过 n/2 的元素时返回 null。
 */
export function majorityOf(nums: readonly number[]): number | null {
  if (nums.length === 0) {
    return null;
  }
  let candidate = nums[0];
  let count = 0;
  for (const value of nums) {
    if (count === 0) {
      candidate = value;
      count = 1;
    } else if (value === candidate) {
      count += 1;
    } else {
      count -= 1;
    }
  }
  let occurrences = 0;
  for (const value of nums) {
    if (value === candidate) {
      occurrences += 1;
    }
  }
  return occurrences * 2 > nums.length ? candidate : null;
}

export function validateNumbers(value: unknown): InputValidationResult {
  if (!Array.isArray(value)) {
    return { valid: false, error: '输入必须是数组，例如 [2,2,1,1,1,2,2]' };
  }
  if (value.length === 0) {
    return { valid: false, error: '数组不能为空' };
  }
  if (value.length > MAX_DEMO_LENGTH) {
    return {
      valid: false,
      error: `演示版最多 ${MAX_DEMO_LENGTH} 个元素（原题 n 可达 5×10^4）`
    };
  }
  for (const item of value) {
    if (typeof item !== 'number' || !Number.isInteger(item) || Math.abs(item) > MAX_ABS_VALUE) {
      return { valid: false, error: `元素必须都是 -${MAX_ABS_VALUE}～${MAX_ABS_VALUE} 之间的整数` };
    }
  }
  const nums = value as number[];
  if (majorityOf(nums) === null) {
    return { valid: false, error: '该输入没有出现次数超过 n/2 的多数元素，请换一组数据' };
  }
  return { valid: true, parsed: nums };
}

export function parseMajorityInput(raw: string): InputValidationResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { valid: false, error: '请输入 JSON 数组，例如 [2,2,1,1,1,2,2]' };
  }
  return validateNumbers(parsed);
}

export function toNumbers(parsed: unknown): number[] {
  const result = validateNumbers(parsed);
  if (!result.valid) {
    return DEFAULT_NUMS;
  }
  return result.parsed as number[];
}

/** 随机数据必须保证存在多数元素，否则另外两种解法无法得出正确答案。 */
export function generateMajorityInput(): string {
  const length = 3 + Math.floor(Math.random() * 9);
  const majority = Math.floor(Math.random() * 19) - 9;
  const other = majority === 9 ? 8 : majority + 1;
  const majorityCount = Math.floor(length / 2) + 1;
  const nums = Array.from({ length }, (_, index) => (index < majorityCount ? majority : other));
  for (let i = nums.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [nums[i], nums[j]] = [nums[j], nums[i]];
  }
  return JSON.stringify(nums);
}
/** 首屏样例的宽松解析：样例一定合法，解析失败时退回默认数组。 */
export function parseNumbers(raw: string): number[] {
  try {
    return toNumbers(JSON.parse(raw));
  } catch {
    return DEFAULT_NUMS;
  }
}
