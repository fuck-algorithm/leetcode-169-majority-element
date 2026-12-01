import { describe, it, expect } from 'vitest';
import { createSolutionRegistry, SAMPLE_INPUTS } from '../../../../features/solutions/solutionRegistry';
import { majorityOf, parseMajorityInput, validateNumbers } from '../../../../features/solutions/majority/input';

const SAMPLE = '[2,2,1,1,1,2,2]';

describe('createSolutionRegistry', () => {
  it('register three independent solutions with isolated ids and names', () => {
    const registry = createSolutionRegistry();
    expect(registry.length).toBeGreaterThanOrEqual(3);
    const ids = registry.map((solution) => solution.id);
    expect(new Set(ids).size).toBe(ids.length);
    const names = registry.map((solution) => solution.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it('every solution has its own step sequence and code anchors', () => {
    const registry = createSolutionRegistry();
    const stepCounts = registry.map((solution) => solution.steps.length);
    expect(Math.max(...stepCounts)).not.toBe(Math.min(...stepCounts));

    for (const solution of registry) {
      expect(solution.steps.length).toBeGreaterThan(2);
      for (const language of ['java', 'python', 'go', 'javascript'] as const) {
        expect(solution.codes[language].code.length).toBeGreaterThan(0);
      }
    }
  });

  it('every step carries an operation and a unique narration', () => {
    for (const solution of createSolutionRegistry()) {
      const narrations = new Set<string>();
      for (const step of solution.steps) {
        expect(step.operation, `${solution.id}#${step.id} 缺 operation`).toBeTruthy();
        expect(step.narration && step.narration.trim().length, `${solution.id}#${step.id} 缺解说`).toBeGreaterThan(0);
        expect(narrations.has(step.narration ?? ''), `${solution.id}#${step.id} 解说与前文重复`).toBe(false);
        narrations.add(step.narration ?? '');
        expect(step.binding.anchorIds.length).toBeGreaterThan(0);
      }
    }
  });

  it('each frame has at most one current/compare pair and stable node ids', () => {
    for (const solution of createSolutionRegistry()) {
      for (const step of solution.steps) {
        const ids = step.frame.nodes.map((node) => node.id);
        expect(new Set(ids).size).toBe(ids.length);

        const current = step.frame.nodes.filter((node) => node.status === 'current');
        const compare = step.frame.nodes.filter((node) => node.status === 'compare');
        expect(current.length).toBeLessThanOrEqual(1);
        expect(compare.length).toBeLessThanOrEqual(2);

        const idSet = new Set(ids);
        for (const edge of step.frame.edges) {
          expect(idSet.has(edge.from) && idSet.has(toEnd(edge.to))).toBe(true);
        }
        for (const label of step.frame.labels) {
          expect(idSet.has(label.targetId)).toBe(true);
        }
      }
    }
  });

  it('adjacent steps keep most element ids in place (stable layout)', () => {
    for (const solution of createSolutionRegistry()) {
      let stable = 0;
      let total = 0;
      for (let i = 1; i < solution.steps.length; i += 1) {
        const before = solution.steps[i - 1].frame.nodes;
        const after = solution.steps[i].frame.nodes;
        const beforeById = new Map(before.map((node) => [node.id, node]));
        for (const node of after) {
          const previous = beforeById.get(node.id);
          if (!previous) {
            continue;
          }
          total += 1;
          if (previous.x === node.x && previous.y === node.y) {
            stable += 1;
          }
        }
      }
      expect(stable / Math.max(total, 1)).toBeGreaterThanOrEqual(0.6);
    }
  });

  it('code anchor ids used by steps exist in all four languages', () => {
    for (const solution of createSolutionRegistry()) {
      const usedAnchors = new Set(solution.steps.flatMap((step) => step.binding.anchorIds));
      for (const language of ['java', 'python', 'go', 'javascript'] as const) {
        const artifact = solution.codes[language];
        for (const anchor of usedAnchors) {
          expect(artifact.anchorLineMap[anchor], `${solution.id}/${language} 缺锚点 ${anchor}`).toBeDefined();
          for (const line of artifact.anchorLineMap[anchor]) {
            expect(line).toBeGreaterThan(0);
            expect(line).toBeLessThanOrEqual(artifact.code.split('\n').length);
          }
        }
      }
    }
  });

  it('每个元素的处理拆成「读取 → 判断 → 执行」三步，分镜足够细', () => {
    const [boyer] = createSolutionRegistry();
    const nums = [2, 2, 1, 1, 1, 2, 2];
    const steps = boyer.stepsFor?.(nums) ?? [];
    const scanSteps = steps.filter(
      (step) => step.binding.anchorIds.includes('loop') || ['read', 'gate', 'set', 'count'].includes(step.operation ?? '')
    );
    // 7 个元素 × 至少 3 步，再叠加 init/verify/return
    expect(steps.length).toBeGreaterThanOrEqual(7 * 3);
    expect(scanSteps.length).toBeGreaterThanOrEqual(7 * 2);

    for (const value of nums) {
      const ops = steps.map((step) => step.operation);
      expect(ops).toContain('read');
      void value;
    }

    // 每个元素的“判断”步都不改 count：与前一步帧完全一致
    const gateSteps = steps.filter((step) => step.operation === 'gate');
    expect(gateSteps.length).toBeGreaterThan(0);
    for (const gate of gateSteps) {
      const previous = steps[gate.id - 1];
      const gateCount = gate.frame.nodes.find((node) => node.id === 'count')?.label;
      const prevCount = previous.frame.nodes.find((node) => node.id === 'count')?.label;
      expect(gateCount).toBe(prevCount);
      // 判断步在两个状态之间，不引入新节点
      expect(gate.frame.nodes.length).toBe(previous.frame.nodes.length);
    }
  });

  it('排序解法把相邻比较拆成比较与交换/不动两步', () => {
    const sort = createSolutionRegistry().find((solution) => solution.id === 'sort-median');
    const steps = sort?.stepsFor?.([2, 2, 1, 1, 1, 2, 2]) ?? [];
    const compares = steps.filter((step) => step.operation === 'compare');
    const results = steps.filter((step) => step.operation === 'swap' || step.operation === 'keep');
    expect(compares.length).toBeGreaterThan(0);
    expect(results.length).toBeGreaterThan(0);
    // 每个比较后面紧跟一个交换/不动
    for (const compare of compares) {
      const next = steps[compare.id + 1];
      if (!next) continue;
      if (next.operation === 'visit' || next.operation === 'return') continue;
      expect(['swap', 'keep']).toContain(next.operation);
    }
  });

  it('哈希计数每步都有计数或判断动作，且计数格只追加不重排', () => {
    const hash = createSolutionRegistry().find((solution) => solution.id === 'hash-count');
    const steps = hash?.stepsFor?.([2, 2, 1, 1, 1, 2, 2]) ?? [];
    expect(steps.some((step) => step.operation === 'count')).toBe(true);
    expect(steps.some((step) => step.operation === 'gate' || step.operation === 'verify')).toBe(true);

    const bucketPositions = new Map<string, string>();
    for (const step of steps) {
      for (const node of step.frame.nodes) {
        if (!node.id.startsWith('bucket-')) continue;
        const position = `${node.x},${node.y}`;
        const previous = bucketPositions.get(node.id);
        if (previous) {
          expect(position, `${node.id} 计数格被重排`).toBe(previous);
        } else {
          bucketPositions.set(node.id, position);
        }
      }
    }
  });

  it('recomputes steps for a new input with the same structure', () => {
    const registry = createSolutionRegistry();
    const custom = [3, 3, 4, 3];
    for (const solution of registry) {
      const steps = solution.stepsFor?.(custom);
      expect(steps && steps.length).toBeGreaterThan(2);
      const last = steps?.[steps.length - 1];
      expect(last?.frame.nodes.some((node) => node.status === 'done')).toBe(true);
    }
  });
});

function toEnd(end: string): string {
  return end;
}

describe('validateInput (each solution shares the same validator)', () => {
  it('accepts a JSON array that has a majority element', () => {
    const registry = createSolutionRegistry();
    for (const solution of registry) {
      const result = solution.validateInput(SAMPLE);
      expect(result.valid).toBe(true);
      expect(result.parsed).toEqual([2, 2, 1, 1, 1, 2, 2]);
    }
  });

  it('rejects malformed JSON, empty arrays and arrays without a majority element', () => {
    const registry = createSolutionRegistry();
    for (const solution of registry) {
      expect(solution.validateInput('abc').valid).toBe(false);
      expect(solution.validateInput('[]').valid).toBe(false);
      expect(solution.validateInput('{"a":1}').valid).toBe(false);
      expect(solution.validateInput('[1,2,3]').valid).toBe(false);
      expect(solution.validateInput('[1.5,1.5]').valid).toBe(false);
      expect(solution.validateInput(`[${Array.from({ length: 20 }, () => 0).join(',')}]`).valid).toBe(false);
    }
  });

  it('generateRandom always produces a valid input with a majority element', () => {
    for (const solution of createSolutionRegistry()) {
      for (let i = 0; i < 30; i += 1) {
        const raw = solution.generateRandom();
        const result = solution.validateInput(raw);
        expect(result.valid, `随机数据不合法: ${raw}`).toBe(true);
        expect(majorityOf(JSON.parse(raw))).not.toBeNull();
      }
    }
  });

  it('samples are all valid', () => {
    for (const sample of SAMPLE_INPUTS) {
      expect(parseMajorityInput(sample.value).valid).toBe(true);
    }
  });
});

describe('majorityOf', () => {
  it('finds the majority element with Boyer-Moore plus verification', () => {
    expect(majorityOf([3, 2, 3])).toBe(3);
    expect(majorityOf([2, 2, 1, 1, 1, 2, 2])).toBe(2);
    expect(majorityOf([1])).toBe(1);
  });

  it('returns null when no element exceeds n/2', () => {
    expect(majorityOf([1, 2, 3])).toBeNull();
    expect(majorityOf([])).toBeNull();
  });

  it('validateNumbers reports the reason for rejection', () => {
    const empty = validateNumbers([]);
    expect(empty.valid).toBe(false);
    expect(empty.error).toContain('空');
    const noMajority = validateNumbers([1, 2, 3]);
    expect(noMajority.error).toContain('多数元素');
  });
});
