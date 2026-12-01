import type { InputSample, InputValidationResult, SolutionDefinition } from '../../types';
import { buildBoyerMoore } from './majority/boyerMoore';
import { buildSortMedian } from './majority/sortCount';
import { buildHashCount } from './majority/hashCount';
import { SAMPLE_INPUTS, generateMajorityInput, parseMajorityInput } from './majority/input';

export { DEFAULT_NUMS, generateMajorityInput, majorityOf, parseMajorityInput, SAMPLE_INPUTS } from './majority/input';

export type SolutionBuildOptions = {
  samples: InputSample[];
  validateInput: (raw: string) => InputValidationResult;
  generateRandom: () => string;
};

/** 每种解法都接受同一组输入校验，但步骤、代码与画布完全独立。 */
const BUILDERS = [buildBoyerMoore, buildHashCount, buildSortMedian];

export function createSolutionRegistry(options?: Partial<SolutionBuildOptions>): SolutionDefinition[] {
  const base: SolutionBuildOptions = {
    samples: options?.samples ?? SAMPLE_INPUTS,
    validateInput: options?.validateInput ?? parseMajorityInput,
    generateRandom: options?.generateRandom ?? generateMajorityInput
  };
  return BUILDERS.map((build) => build(base));
}
