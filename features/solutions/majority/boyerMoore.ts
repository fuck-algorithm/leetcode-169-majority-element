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
import { laneNode, arrayNodes, metricItem, slotArrow, STAGE, thresholdOf, type ArrowSpec } from './stage';
import { withIds, type StepDraft } from './ordering';

/**
 * Boyer-Moore 投票：候选 candidate + 票数 count，O(n) 时间、O(1) 空间。
 * 每步只做一个语义动作：读 → 换候选 / 加票 / 减票；最后再扫一遍确认超过一半。
 * 步骤在构建时一次性预计算，播放器只重放快照。
 */

type CandidateState = 'vacant' | 'challenger' | 'incumbent' | 'confirmed';

type Snapshot = {
  index: number;
  candidate: number | null;
  count: number;
  state: CandidateState;
};

const CANDIDATE_POS = { x: STAGE.laneX, y: STAGE.laneY1 };
const COUNT_POS = { x: STAGE.laneX, y: STAGE.laneY2 };
const RESULT_POS = { x: STAGE.laneX, y: STAGE.laneY3 };

const CANDIDATE_SUBLABEL: Record<CandidateState, string> = {
  vacant: '票数为 0，等待新候选',
  challenger: '刚刚接替成为候选',
  incumbent: '候选保持，未被推翻',
  confirmed: '确认出现次数超过 n/2'
};

function candidateStatus(state: CandidateState): NodeStatus {
  if (state === 'confirmed') return 'done';
  if (state === 'challenger') return 'compare';
  if (state === 'incumbent') return 'visited';
  return 'idle';
}

function countStatus(snapshot: Snapshot): NodeStatus {
  if (snapshot.state === 'confirmed') return 'done';
  return snapshot.count > 0 ? 'visited' : 'idle';
}

function laneNodes(snapshot: Snapshot, result: number | null): CanvasNode[] {
  return [
    laneNode(
      'candidate',
      snapshot.candidate == null ? '—' : snapshot.candidate,
      CANDIDATE_POS,
      candidateStatus(snapshot.state),
      CANDIDATE_SUBLABEL[snapshot.state],
      34
    ),
    laneNode('count', snapshot.count, COUNT_POS, countStatus(snapshot), `${snapshot.count} 张未被抵消的票`, 28),
    laneNode(
      'result',
      result == null ? '待确认' : result,
      RESULT_POS,
      result == null ? 'idle' : 'done',
      result == null ? '扫描结束后二次确认' : '出现次数超过 n/2',
      30
    )
  ];
}

function laneLabels(): CanvasLabel[] {
  return [
    {
      id: 'candidate-caption',
      targetId: 'candidate',
      text: 'candidate 候选',
      detail: '票数归零时换成当前元素',
      position: 'top',
      variant: 'callout',
      tone: 'accent'
    },
    {
      id: 'count-caption',
      targetId: 'count',
      text: 'count 票数',
      detail: '同值 +1，异值 −1',
      position: 'right',
      variant: 'callout',
      tone: 'neutral'
    }
  ];
}

type FrameExtra = {
  result?: number | null;
  arrow?: ArrowSpec;
  notes?: string[];
  visitedAll?: boolean;
};

function frameOf(nums: readonly number[], snapshot: Snapshot, extra: FrameExtra = {}): CanvasFrame {
  const nodes: CanvasNode[] = [
    ...arrayNodes(nums, {
      current: snapshot.index,
      visitedBefore: extra.visitedAll ? nums.length : snapshot.index,
      doneValues: extra.result == null ? undefined : [extra.result]
    }),
    ...laneNodes(snapshot, extra.result ?? null)
  ];
  return {
    nodes,
    edges: [],
    arrows: extra.arrow ? [slotArrow(extra.arrow.id, extra.arrow.from.x, extra.arrow.to, extra.arrow.text, { kind: extra.arrow.kind, curve: extra.arrow.curve })] : [],
    labels: laneLabels(),
    notes: extra.notes ?? [],
    metrics: [
      metricItem('已扫描', `${Math.min(snapshot.index + 1, nums.length)} / ${nums.length}`),
      metricItem('count', snapshot.count),
      metricItem('多数门槛', thresholdOf(nums.length))
    ]
  };
}

/** 扫描阶段快照：count==0 取当前元素；同值 +1；异值 −1。 */
function scanSnapshots(nums: readonly number[]): Snapshot[] {
  const snapshots: Snapshot[] = [];
  let candidate: number | null = null;
  let count = 0;

  nums.forEach((value, index) => {
    if (count === 0) {
      candidate = value;
      count = 1;
      snapshots.push({ index, candidate, count, state: 'challenger' });
      return;
    }
    if (value === candidate) {
      count += 1;
      snapshots.push({ index, candidate, count, state: 'incumbent' });
      return;
    }
    count -= 1;
    snapshots.push({ index, candidate, count, state: 'incumbent' });
  });

  return snapshots;
}

function slotCenter(nums: readonly number[], index: number): { x: number; y: number } {
  const nodes = arrayNodes(nums);
  const node = nodes[index] ?? nodes[0];
  return { x: node?.x ?? 0, y: STAGE.arrayY };
}

function arrowTo(snapshot: Snapshot, nums: readonly number[], target: { x: number; y: number }, text: string): ArrowSpec {
  const from = slotCenter(nums, snapshot.index);
  return { id: `flow-a${snapshot.index}`, from: { x: from.x, y: from.y }, to: target, text, curve: 36 };
}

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
            // anchor:reveal
            if (count == 0) { candidate = x; count = 1; }
            // anchor:vote
            else if (x == candidate) count++;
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
            # anchor:reveal
            if count == 0:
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
		// anchor:reveal
		if count == 0 {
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
    // anchor:reveal
    if (count === 0) {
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
    stepsFor: (parsed) => boyerSteps(toNumbers(parsed))
  };
}

export function boyerSteps(nums: readonly number[]): AlgorithmStep[] {
  const finalResult = majorityOf(nums);
  const snapshots = scanSnapshots(nums);
  const threshold = thresholdOf(nums.length);
  const drafts: StepDraft[] = [];

  drafts.push({
    title: '初始化',
    description: `数组共 ${nums.length} 个元素，多数元素至少要出现 ${threshold} 次。`,
    narration: '候选和票数都清零，从下标 0 开始扫描；每个元素只触发一个判断。',
    operation: 'init',
    binding: { anchorIds: ['init'], variables: { candidate: '—', count: 0, n: nums.length, 门槛: threshold } },
    frame: frameOf(nums, { index: 0, candidate: null, count: 0, state: 'vacant' }, {
      notes: ['右侧记录 candidate 与 count']
    })
  });

  snapshots.forEach((snapshot, offset) => {
    const value = nums[snapshot.index];
    const previous = offset === 0 ? null : snapshots[offset - 1].candidate;

    if (snapshot.state === 'challenger') {
      drafts.push({
        title: `读取 nums[${snapshot.index}] = ${value}`,
        description: `count 为 0，${value} 成为新的候选，票数记为 1。`,
        narration:
          previous == null
            ? `count 归零，先把 ${value} 立为候选，后面的元素要么支持它、要么抵消它。`
            : `上一轮票数被抵消到 0，${value} 接替成为新候选，${previous} 的票数全部作废。`,
        operation: 'insert',
        binding: {
          anchorIds: ['loop', 'reveal'],
          variables: { i: snapshot.index, x: value, candidate: snapshot.candidate, count: snapshot.count }
        },
        frame: frameOf(nums, snapshot, {
          arrow: arrowTo(snapshot, nums, { x: CANDIDATE_POS.x - 40, y: CANDIDATE_POS.y }, `候选换成 ${value}`),
          notes: ['count 归零才换候选']
        })
      });
      return;
    }

    if (value === snapshot.candidate) {
      drafts.push({
        title: `读取 nums[${snapshot.index}] = ${value}`,
        description: `nums[${snapshot.index}] = ${value} 与候选相同，count 加到 ${snapshot.count}。`,
        narration: `第 ${snapshot.index} 个元素与候选 ${value} 相同，相当于给候选投了一张支持票，票数涨到 ${snapshot.count}。`,
        operation: 'match',
        binding: {
          anchorIds: ['loop', 'vote'],
          variables: { i: snapshot.index, x: value, candidate: snapshot.candidate, count: snapshot.count }
        },
        frame: frameOf(nums, snapshot, {
          arrow: arrowTo(snapshot, nums, { x: COUNT_POS.x - 40, y: COUNT_POS.y }, `${value} 同票 +1`),
          notes: ['同值加票']
        })
      });
      return;
    }

    drafts.push({
      title: `读取 nums[${snapshot.index}] = ${value}`,
      description: `nums[${snapshot.index}] = ${value} 与候选 ${snapshot.candidate} 不同，count 减到 ${snapshot.count}。`,
      narration: `第 ${snapshot.index} 个元素是 ${value}，与候选 ${snapshot.candidate} 不同，两者互相抵消一张票，count 降到 ${snapshot.count}。`,
      operation: 'compare',
      binding: {
        anchorIds: ['loop', 'challenge'],
        variables: { i: snapshot.index, x: value, candidate: snapshot.candidate, count: snapshot.count }
      },
      frame: frameOf(nums, snapshot, {
        arrow: arrowTo(snapshot, nums, { x: COUNT_POS.x - 40, y: COUNT_POS.y }, `${value} 抵消 −1`),
        notes: ['异值减票']
      })
    });
  });

  const last = snapshots[snapshots.length - 1];
  const candidate = last?.candidate ?? nums[0];

  drafts.push({
    title: '二次确认候选',
    description: `扫描结束，候选是 ${candidate}；再完整遍历一遍统计它的出现次数。`,
    narration: `投票只保证候选最可能成为多数元素，所以还要把 ${candidate} 的出现次数完整数一遍才能下结论。`,
    operation: 'visit',
    binding: { anchorIds: ['verify'], variables: { candidate, n: nums.length, 门槛: threshold } },
    frame: frameOf(
      nums,
      { index: nums.length - 1, candidate, count: last?.count ?? 0, state: 'incumbent' },
      { visitedAll: true, notes: ['第一遍投票结束', '第二遍只做计数'] }
    )
  });

  drafts.push({
    title: finalResult == null ? '不存在多数元素' : `返回 ${finalResult}`,
    description:
      finalResult == null
        ? '计数结果显示没有元素超过 n/2，返回 -1。'
        : `计数确认 ${finalResult} 出现次数超过 n/2，它就是多数元素。`,
    narration:
      finalResult == null
        ? '没有任何元素超过 n/2，输入不满足题目保证，返回 -1。'
        : `${finalResult} 的出现次数超过一半，所有同值槽位标为结果，动画停在答案状态。`,
    operation: 'return',
    binding: { anchorIds: ['return'], variables: { candidate, result: finalResult, n: nums.length } },
    frame: frameOf(
      nums,
      { index: nums.length - 1, candidate, count: last?.count ?? 0, state: 'confirmed' },
      {
        result: finalResult,
        notes: finalResult == null ? ['未找到多数元素'] : [`${finalResult} 出现次数超过 n/2`]
      }
    )
  });

  return withIds(drafts);
}
