import type { AlgorithmStep } from '../../../types';
import { majorityOf } from './input';
import { withIds, type StepDraft } from './ordering';
import { COUNT_POS, CANDIDATE_POS, arrowToLane } from './boyerLane';
import { frameOf, scanSnapshots } from './boyerFrames';
import { thresholdOf } from './stage';

type ElementBranch = 'empty' | 'same' | 'different';

const GATE_TEXT: Record<ElementBranch, string> = {
  empty: 'count 为 0：当前元素直接成为候选',
  same: '候选相同：给候选加一票',
  different: '与候选不同：互相抵消一张票'
};

const RESULT_TEXT: Record<ElementBranch, string> = {
  empty: '定候选',
  same: '同票计数 +1',
  different: '异值抵消 −1'
};

/** 本元素走哪条分支（由快照直接给出）。 */
function branchOf(snapshot: { branch: ElementBranch }): ElementBranch {
  return snapshot.branch;
}

/**
 * Boyer-Moore 的分镜生成器：每个元素拆成「读取 → 判断 → 执行」三步。
 * 快照在构建时一次算完，播放器只重放结果。
 */

export function boyerSteps(nums: readonly number[]): AlgorithmStep[] {
  const finalResult = majorityOf(nums);
  const snapshots = scanSnapshots(nums);
  const threshold = thresholdOf(nums.length);
  const drafts: StepDraft[] = [];

  drafts.push({
    title: '初始化',
    description: `数组共 ${nums.length} 个元素，多数元素至少要出现 ${threshold} 次。`,
    narration: '候选和票数都清零；接下来每个元素先读入、再做一次判断，最后只执行一个动作。',
    operation: 'init',
    binding: { anchorIds: ['init'], variables: { candidate: '—', count: 0, n: nums.length, 门槛: threshold } },
    frame: frameOf(nums, { ...snapshots[0], index: 0, candidate: null, count: 0, state: 'vacant' }, {
      notes: ['右侧记录 candidate 与 count'],
      phase: 'init'
    })
  });

  snapshots.forEach((snapshot, offset) => {
    const value = nums[snapshot.index];
    const branch = branchOf(snapshot);
    const previous = offset === 0 ? null : snapshots[offset - 1].candidate;
    const step = offset + 1;

    // ① 读取：焦点落在当前槽位，候选与票数保持上一步状态
    drafts.push({
      title: `第 ${step} 步 · 读取 nums[${snapshot.index}]`,
      description: `把 nums[${snapshot.index}] = ${value} 读到变量 x；此时候选 ${previous ?? '（空）'}，票数 ${snapshot.previousCount}。`,
      narration: `第 ${offset + 1} 个元素：先把下标 ${snapshot.index} 上的值 ${value} 读入变量 x；读取本身不改变候选和票数，下一步才做判断。`,
      operation: 'read',
      binding: {
        anchorIds: ['loop'],
        variables: { i: snapshot.index, x: value, candidate: previous ?? '—', count: snapshot.previousCount }
      },
      frame: frameOf(nums, { ...snapshot, candidate: previous, count: snapshot.previousCount, state: branch === 'empty' ? 'vacant' : 'incumbent' }, {
        phase: 'read',
        notes: [`x = ${value}`]
      })
    });

    // ② 判断：只判断、不改变数据结构
    drafts.push({
      title: `第 ${step} 步 · 判断 ${value} 与候选的关系`,
      description: `${GATE_TEXT[branch]}。（候选 ${previous ?? '（空）'}，票数 ${snapshot.previousCount}）`,
      narration: `读完下标 ${snapshot.index} 的 ${value}，对照候选 ${previous ?? '（空）'} 与票数 ${snapshot.previousCount}：${GATE_TEXT[branch]}；这一步只决定代码往哪条分支走，数据还没有变。`,
      operation: 'gate',
      binding: {
        anchorIds: ['loop', 'gate'],
        variables: { i: snapshot.index, x: value, candidate: previous ?? '—', count: snapshot.previousCount }
      },
      frame: frameOf(
        nums,
        { ...snapshot, candidate: previous, count: snapshot.previousCount, state: branch === 'empty' ? 'vacant' : 'incumbent' },
        {
          phase: 'gate',
          compareIndex: snapshot.index,
          branchCallout: { text: `分支：${RESULT_TEXT[branch]}`, detail: GATE_TEXT[branch] },
          notes: [`命中分支：${RESULT_TEXT[branch]}`]
        }
      )
    });

    // ③ 执行：一步只落一个结果
    if (branch === 'empty') {
      drafts.push({
        title: `第 ${step} 步 · 定候选：candidate = ${value}`,
        description: `count 为 0，把 ${value} 设为候选、票数记为 1。`,
        narration:
          previous == null
            ? `票数为 0 说明前面的元素全部互相抵消了，于是让 ${value} 开局，票数从 0 记成 1。`
            : `上一次抵消把 count 打回 0，${previous} 的票数全部作废，${value} 接替成为新候选。`,
        operation: 'set',
        binding: {
          anchorIds: ['set'],
          variables: { i: snapshot.index, x: value, candidate: snapshot.candidate, count: snapshot.count }
        },
        frame: frameOf(nums, snapshot, {
          phase: 'set',
          arrow: arrowToLane(nums, snapshot.index, { x: CANDIDATE_POS.x - 40, y: CANDIDATE_POS.y }, `候选 ← ${value}`),
          notes: ['count 归零才换候选']
        })
      });
      return;
    }

    if (branch === 'same') {
      drafts.push({
        title: `第 ${step} 步 · 计票：count ${snapshot.previousCount} → ${snapshot.count}`,
        description: `nums[${snapshot.index}] = ${value} 与候选相同，count 从 ${snapshot.previousCount} 加到 ${snapshot.count}。`,
        narration: `${value} 与候选一致，相当于给候选投了一张支持票，count 从 ${snapshot.previousCount} 涨到 ${snapshot.count}。`,
        operation: 'count',
        binding: {
          anchorIds: ['vote'],
          variables: { i: snapshot.index, x: value, candidate: snapshot.candidate, count: snapshot.count }
        },
        frame: frameOf(nums, snapshot, {
          phase: 'count',
          arrow: arrowToLane(nums, snapshot.index, { x: COUNT_POS.x - 40, y: COUNT_POS.y }, `count +1 → ${snapshot.count}`),
          notes: ['同值加票']
        })
      });
      return;
    }

    drafts.push({
      title: `第 ${step} 步 · 抵消：count ${snapshot.previousCount} → ${snapshot.count}`,
      description: `nums[${snapshot.index}] = ${value} 与候选 ${snapshot.candidate} 不同，count 从 ${snapshot.previousCount} 减到 ${snapshot.count}。`,
      narration: `${value} 是“反对票”，与候选 ${snapshot.candidate} 的支持票互相抵消一张，count 从 ${snapshot.previousCount} 降到 ${snapshot.count}${snapshot.count === 0 ? '，这个候选被清零' : ''}。`,
      operation: 'compare',
      binding: {
        anchorIds: ['challenge'],
        variables: { i: snapshot.index, x: value, candidate: snapshot.candidate, count: snapshot.count }
      },
      frame: frameOf(nums, snapshot, {
        phase: 'compare',
        compareIndex: snapshot.index,
        arrow: arrowToLane(nums, snapshot.index, { x: COUNT_POS.x - 40, y: COUNT_POS.y }, `count −1 → ${snapshot.count}`),
        notes: ['异值减票']
      })
    });
  });

  const last = snapshots[snapshots.length - 1];
  const candidate = last?.candidate ?? nums[0];
  const occurrences = nums.filter((value) => value === candidate).length;

  drafts.push({
    title: '二次校验：统计候选出现次数',
    description: `第一遍投票结束，候选是 ${candidate}；第二遍完整遍历，数出它出现 ${occurrences} 次。`,
    narration: `投票只能证明候选“最可能”过半，所以还要把 ${candidate} 的出现次数逐个数出来：结果是 ${occurrences} 次，门槛是 ${threshold} 次。`,
    operation: 'verify',
    binding: {
      anchorIds: ['verify'],
      variables: { candidate, occurrences, 门槛: threshold, n: nums.length }
    },
    frame: frameOf(
      nums,
      { ...last, state: 'incumbent' },
      { phase: 'verify', visitedAll: true, notes: ['第一遍投票结束', `第二遍：${candidate} 出现 ${occurrences} 次`] }
    )
  });

  drafts.push({
    title: finalResult == null ? '不存在多数元素' : `返回 ${finalResult}`,
    description:
      finalResult == null
        ? `计数结果显示 ${candidate} 只有 ${occurrences} 次，没有元素超过 n/2，返回 -1。`
        : `${occurrences} ≥ ${threshold}，确认 ${finalResult} 是多数元素，返回它。`,
    narration:
      finalResult == null
        ? `${candidate} 只出现 ${occurrences} 次，没过 ${threshold} 的门槛，输入不满足题目保证，返回 -1。`
        : `${occurrences} 次已经超过一半，答案锁定为 ${finalResult}，数组里所有同值槽位一起标成结果。`,
    operation: 'return',
    binding: { anchorIds: ['return'], variables: { candidate, result: finalResult, occurrences, 门槛: threshold } },
    frame: frameOf(
      nums,
      { ...last, state: 'confirmed' },
      {
        phase: 'return',
        result: finalResult,
        visitedAll: true,
        notes: finalResult == null ? ['未找到多数元素'] : [`${finalResult} 出现 ${occurrences} 次`]
      }
    )
  });

  return withIds(drafts);
}


