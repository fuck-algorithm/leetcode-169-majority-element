import type { AlgorithmStep } from '../../../types';

/**
 * 数组槽位的“排序视图”：元素身份由原始下标决定，坐标由它在有序序列中的名次决定。
 * 排序类解法靠这个视图展示“换位”，而不是重新生成节点。
 */
export type OrderedSlot = {
  originalIndex: number;
  value: number;
  rank: number;
};

export type Swap = { left: number; right: number };

/** 用稳定排序算出每个元素升序后的名次（相等值按原下标先后）。 */
export function orderedSlots(nums: readonly number[]): OrderedSlot[] {
  const items = nums.map((value, originalIndex) => ({ value, originalIndex }));
  items.sort((a, b) => (a.value === b.value ? a.originalIndex - b.originalIndex : a.value - b.value));
  return items.map((item, rank) => ({ originalIndex: item.originalIndex, value: item.value, rank }));
}

/** 模拟冒泡排序，记录每次相邻交换（记录的是两个元素的原始下标）。 */
export function bubbleSwaps(nums: readonly number[]): Swap[] {
  const values = [...nums];
  const ids = nums.map((_, index) => index);
  const swaps: Swap[] = [];
  for (let round = 0; round < values.length; round += 1) {
    let swapped = false;
    for (let i = 1; i < values.length - round; i += 1) {
      if (values[i - 1] > values[i]) {
        [values[i - 1], values[i]] = [values[i], values[i - 1]];
        [ids[i - 1], ids[i]] = [ids[i], ids[i - 1]];
        swaps.push({ left: ids[i - 1], right: ids[i] });
        swapped = true;
      }
    }
    if (!swapped) {
      break;
    }
  }
  return swaps;
}

/** 应用前 `completed` 次交换后的名次视图。 */
export function ranksAfterSwaps(nums: readonly number[], swaps: readonly Swap[], completed: number): OrderedSlot[] {
  const ids = nums.map((_, index) => index);
  const applied = Math.min(Math.max(completed, 0), swaps.length);
  for (let i = 0; i < applied; i += 1) {
    const leftPos = ids.indexOf(swaps[i].left);
    const rightPos = ids.indexOf(swaps[i].right);
    [ids[leftPos], ids[rightPos]] = [ids[rightPos], ids[leftPos]];
  }
  return ids.map((originalIndex, rank) => ({ originalIndex, value: nums[originalIndex], rank }));
}

/** 目标名次表：value -> 升序名次，供标签与断言使用。 */
export function rankOfValue(slots: readonly OrderedSlot[]): Map<number, number> {
  const map = new Map<number, number>();
  for (const slot of slots) {
    if (!map.has(slot.value)) {
      map.set(slot.value, slot.rank);
    }
  }
  return map;
}

export type StepDraft = Omit<AlgorithmStep, 'id'>;

/** 给草稿补上递增 id，保证步骤序号连续。 */
export function withIds(drafts: readonly StepDraft[]): AlgorithmStep[] {
  return drafts.map((draft, index) => ({ ...draft, id: index }));
}
