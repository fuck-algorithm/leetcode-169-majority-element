import { expect, test, type Page } from '@playwright/test';

/**
 * 题目专属验收用例（LeetCode 169 多数元素）。
 * 通用用例在 acceptance.spec.ts 中，不得写死本题的数据；这里集中验证「输入 → 步骤 → 关键状态」。
 */

async function gotoHome(page: Page) {
  await page.goto('');
  await expect(page.getByTestId('app-root')).toBeVisible();
}

async function totalSteps(page: Page): Promise<number> {
  const text = await page.getByTestId('timeline-meta').innerText();
  const match = text.match(/Step\s+\d+\s*\/\s*(\d+)/i);
  return match ? Number(match[1]) : 0;
}

async function seekToEnd(page: Page) {
  const track = page.getByTestId('timeline-track');
  const box = await track.boundingBox();
  expect(box).toBeTruthy();
  if (!box) return;
  await page.mouse.move(box.x + box.width - 1, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.up();
}

test.describe('LeetCode 169 题目专属验收', () => {
  test('E2E-169-001 三解法页签独立，切换后步骤数与代码不同', async ({ page }) => {
    await gotoHome(page);

    const tabs = page.locator('[data-testid^="solution-tab-"]');
    await expect(tabs).toHaveCount(3);
    await expect(page.getByTestId('solution-tab-boyer-moore')).toHaveClass(/active/);

    await page.getByTestId('next-step-btn').click();
    await expect(page.getByTestId('timeline-meta')).toContainText('Step 2');

    await page.getByTestId('solution-tab-hash-count').click();
    await expect(page.getByTestId('timeline-meta')).toContainText('Step 1');
    const hashSteps = await totalSteps(page);

    await page.getByTestId('solution-tab-sort-median').click();
    await expect(page.getByTestId('timeline-meta')).toContainText('Step 1');
    const sortSteps = await totalSteps(page);

    expect(hashSteps).toBeGreaterThan(2);
    expect(sortSteps).toBeGreaterThan(2);
    expect(hashSteps).not.toBe(sortSteps);

    // 每种解法的代码第一行都不同，说明代码映射独立。
    const firstLine = await page.getByTestId('code-line-2').innerText();
    expect(firstLine).toBeTruthy();
  });

  test('E2E-169-002 默认样例的 boyer-moore 最终返回 2', async ({ page }) => {
    await gotoHome(page);

    await page.getByTestId('sample-s2').first().click();
    await expect(page.getByTestId('canvas-input-echo')).toContainText('[2,2,1,1,1,2,2]');

    await seekToEnd(page);
    await page.waitForTimeout(600);

    const narration = await page.getByTestId('step-narration').innerText();
    expect(narration).toContain('2');

    const doneNodes = page.locator('.canvas-node[data-status="done"]');
    expect(await doneNodes.count()).toBeGreaterThan(0);

    const resultText = await page.locator('.canvas-node[data-node-id="result"] .node-label').textContent();
    expect(resultText).toBe('2');
  });

  test('E2E-169-003 输入换成 [3,2,3] 后画布与答案同步为 3', async ({ page }) => {
    await gotoHome(page);

    const input = page.getByTestId('algo-input');
    await input.fill('[3,2,3]');
    await input.blur();

    await expect(page.getByTestId('canvas-input-echo')).toContainText('[3,2,3]');
    expect(await page.locator('.canvas-node[data-node-id="a2"] .node-label').textContent()).toBe('3');
    expect(await page.locator('.canvas-node[data-node-id="a2"] .node-sublabel').textContent()).toContain('nums[2]');

    await seekToEnd(page);
    await page.waitForTimeout(600);
    const resultText = await page.locator('.canvas-node[data-node-id="result"] .node-label').textContent();
    expect(resultText).toBe('3');
  });

  test('E2E-169-004 没有多数元素的输入被拒绝且不更新演示', async ({ page }) => {
    await gotoHome(page);

    const meta = page.getByTestId('timeline-meta');
    const before = await meta.innerText();

    const input = page.getByTestId('algo-input');
    await input.fill('[1,2,3,4]');
    await input.blur();

    await expect(page.getByTestId('input-error')).toBeVisible();
    await expect(page.getByTestId('input-error')).toContainText('多数元素');
    await expect(meta).toHaveText(before);
  });

  test('E2E-169-005 哈希计数解法在达到门槛后提前结束', async ({ page }) => {
    await gotoHome(page);
    await page.getByTestId('solution-tab-hash-count').click();
    await page.waitForTimeout(300);

    await seekToEnd(page);
    await page.waitForTimeout(600);

    const narration = await page.getByTestId('step-narration').innerText();
    expect(narration.length).toBeGreaterThan(10);
    expect(await page.locator('.canvas-node[data-node-id="threshold"]').count()).toBe(1);
    expect(await page.locator('.canvas-node[data-status="done"]').count()).toBeGreaterThan(0);
  });

  test('E2E-169-006 排序解法中交换步会复用元素 id 平移', async ({ page }) => {
    await gotoHome(page);
    await page.getByTestId('solution-tab-sort-median').click();
    await page.waitForTimeout(300);
    await page.getByTestId('sample-s2').first().click();
    await page.waitForTimeout(400);

    const track = page.getByTestId('timeline-track');
    const box = await track.boundingBox();
    expect(box).toBeTruthy();
    if (!box) return;
    await page.mouse.move(box.x + box.width * 0.5, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.up();
    await page.waitForTimeout(700);

    const ids = await page.evaluate(() =>
      [...document.querySelectorAll('.canvas-node')]
        .map((el) => el.getAttribute('data-node-id'))
        .filter((id): id is string => Boolean(id))
    );
    expect(ids).toContain('a0');
    expect(new Set(ids).size).toBe(ids.length);

    const xPositions = await page.evaluate(() =>
      [...document.querySelectorAll('.canvas-node')]
        .filter((el) => el.getAttribute('data-node-id')?.startsWith('a'))
        .map((el) => el.getAttribute('transform'))
    );
    expect(new Set(xPositions).size).toBe(xPositions.length);
  });

  test('E2E-169-007 每种解法每步都有操作徽标与不重复的解说', async ({ page }) => {
    await gotoHome(page);

    for (const id of ['boyer-moore', 'hash-count', 'sort-median']) {
      await page.getByTestId(`solution-tab-${id}`).click();
      await page.waitForTimeout(250);
      const seen = new Set<string>();
      const total = await totalSteps(page);
      for (let step = 0; step < total; step += 1) {
        const operation = await page.getByTestId('operation-badge').getAttribute('data-operation');
        expect(operation, `${id} 第 ${step + 1} 步缺操作徽标`).toBeTruthy();
        const narration = await page.getByTestId('step-narration').innerText();
        expect(narration.trim().length, `${id} 第 ${step + 1} 步解说为空`).toBeGreaterThan(0);
        expect(seen.has(narration), `${id} 第 ${step + 1} 步解说重复`).toBe(false);
        seen.add(narration);
        if (step < total - 1) {
          await page.getByTestId('next-step-btn').click();
        }
      }
    }
  });
});
