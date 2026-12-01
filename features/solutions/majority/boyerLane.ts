import type { CanvasArrow, CanvasLabel, CanvasNode, NodeStatus } from '../../../types';
import { arrayNodes, laneNode, makeArrow, STAGE } from './stage';

/**
 * Boyer-Moore 的右侧泳道：candidate / count / result 三张卡片 + 标注。
 * 坐标固定在 STAGE 上，步骤之间只换状态与文案，不做整块重排。
 */

export const CANDIDATE_POS = { x: STAGE.laneX, y: STAGE.laneY1 };
export const COUNT_POS = { x: STAGE.laneX, y: STAGE.laneY2 };
export const RESULT_POS = { x: STAGE.laneX, y: STAGE.laneY3 };

/** 候选的显示态：空 / 刚被替换 / 保持中 / 已确认 */
export type CandidateState = 'vacant' | 'challenger' | 'incumbent' | 'confirmed';

export type ScanSnapshot = {
  index: number;
  candidate: number | null;
  count: number;
  /** 处理本元素之前的票数 */
  previousCount: number;
  /** 本元素命中的分支 */
  branch: 'empty' | 'same' | 'different';
  state: CandidateState;
};

const CANDIDATE_SUBLABEL: Record<CandidateState, string> = {
  vacant: '票数为 0，等待新候选',
  challenger: '当前元素成为新候选',
  incumbent: '候选保持，未被推翻',
  confirmed: '确认出现次数超过 n/2'
};

function candidateStatus(state: CandidateState): NodeStatus {
  if (state === 'confirmed') return 'done';
  if (state === 'challenger') return 'compare';
  if (state === 'incumbent') return 'visited';
  return 'idle';
}

export function laneNodes(snapshot: ScanSnapshot, result: number | null): CanvasNode[] {
  return [
    laneNode(
      'candidate',
      snapshot.candidate == null ? '—' : snapshot.candidate,
      CANDIDATE_POS,
      candidateStatus(snapshot.state),
      CANDIDATE_SUBLABEL[snapshot.state],
      34
    ),
    laneNode(
      'count',
      snapshot.count,
      COUNT_POS,
      snapshot.state === 'confirmed' ? 'done' : snapshot.count > 0 ? 'visited' : 'idle',
      `${snapshot.count} 张未被抵消的票`,
      28
    ),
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

export function laneLabels(): CanvasLabel[] {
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

/** 从数组槽位下沿弯一道弧线指向泳道目标，文字写明本步动作。 */
export function arrowToLane(
  nums: readonly number[],
  index: number,
  target: { x: number; y: number },
  text: string
): CanvasArrow {
  const slot = arrayNodes(nums)[index];
  return makeArrow({
    id: `flow-a${index}`,
    from: { x: slot?.x ?? 0, y: STAGE.arrayY + 40 },
    to: target,
    text,
    kind: 'transfer',
    curve: 36,
    labelPosition: 0.55
  });
}
