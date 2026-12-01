# 动画规格说明（ANIMATION_SPEC）

> 对应验收项：AC-023（动效语法与教学层完整）。本文件在实现画布前填写，验收时逐条核对。
> 方法论见 Skill 内置的《动画与运动设计规范》（`references/08-animation-motion-design.md`）。

## 1. 本题结构与焦点

| 项目 | 内容 |
| --- | --- |
| 主数据结构 | 数组 `nums`（槽位 id 固定为 `a{index}`，横坐标由元素个数推导） |
| 辅助结构 | 右侧泳道：Boyer-Moore 的 `candidate` / `count` / `result`；哈希计数的计数格 `bucket-{value}` |
| 必须画出的标量 | `i`、`candidate`、`count`、多数门槛 `⌊n/2⌋+1` |
| 每步焦点上限 | 1 个 `current`；比较态最多 2 个 `compare` |
| 步骤总数 | Boyer-Moore 5–12 步；哈希计数 4–9 步；排序取中位数 4–13 步（交换步按 10 步上限抽样） |

三种解法各自 `SolutionDefinition`，步骤、代码锚点、画布布局互不复用状态；切换页签时播放器重置到 Step 1。

## 2. 步骤规划表（Boyer-Moore 投票，输入 `[2,2,1,1,1,2,2]`）

| step | operation | 焦点元素 | 状态变化 | 解说要点 | 代码锚点 |
| --- | --- | --- | --- | --- | --- |
| 0 | init | `a0` | 新候选卡 `candidate`/`count` 入场，状态 idle | 候选与票数清零，从下标 0 开始 | init |
| 1 | insert | `a0` | `a0`: idle → current；候选卡 → compare | count 归零，先把 2 立为候选 | loop, reveal |
| 2 | match | `a1` | `a0`: current → visited；`a1`: current；count 0→1 | 同值加票 | loop, vote |
| 3 | compare | `a2` | `a2`: current；count 1→0，候选卡回落 idle | 异值抵消一张票 | loop, challenge |
| 4 | insert | `a3` | 候选换成 1（箭头「候选换成 1」） | 上一轮票数归零，1 接替候选 | loop, reveal |
| … | match / compare 交替 | 当前槽位 | 只有焦点与 count 变化 | 同值 +1、异值 −1 | loop, vote / challenge |
| N-1 | visit | 全数组 | 全部槽位 visited | 第一遍投票结束，进入二次计数 | verify |
| N | return | 结果卡 | 结果卡 → done；同值槽位 → done | 票数超过 n/2，动画停在答案 | return |

哈希计数：`init → read（新值/旧值，计数格新增或原地 +1）→ match（达到门槛提前返回）→ return`。
排序取中位数：`init → swap（相邻交换，元素按名次平移）→ compare（定位中点）→ return`。

要求：

- 每行只允许一个语义动作（`operation`），相邻步骤的 `narration` 不重复（单测断言）。
- 相邻步骤 60% 以上元素坐标不变（单测 `stable layout` 断言）。

## 3. 运动语法

| 变化 | 实现 | 时长（1x） | 缓动 |
| --- | --- | --- | --- |
| 入场 | 0.6 倍缩放 + 淡入 | 220ms | easeBackOut |
| 移动 | `transform` 平移 | 360ms | easeCubicOut |
| 状态切换 | CSS 颜色过渡 | 240ms | ease |
| 退场 | 淡出后由 `fadeOutAndRemove` 移除 | 180ms | easeCubicIn |
| 箭头 | `pathLength=1` + dash offset 生长 | 420ms | easeCubicOut |

时间 token 统一来自 `features/animation/motion.ts` 的 `MOTION`，组件内不散落魔法数字。
播放停留 `dwellMs = 1000`，`updateMs ≤ dwellMs × 0.45`，倍速时动画与停留同步缩放。

## 4. 状态图例

| 状态 | 含义 | 本题是否使用 |
| --- | --- | --- |
| `current` | 当前读取的元素 | 是 |
| `compare` | 被挑战的候选 / 计数格 / 交换对 | 是 |
| `visited` | 已扫描、已被抵消或计数已更新 | 是 |
| `done` | 最终多数元素及其同值槽位 | 是 |
| `path` | 排序解法中的中位槽位 | 是 |
| `error` | 不满足多数条件（输入校验阶段拒绝，不会进画布） | 否 |

- 图例固定展示 `current/compare/visited/done`，使用 `path` 时自动追加，顺序不变。
- 颜色不是唯一信号：`current` 有虚线光晕脉冲，`done`/`path` 加粗描边。
- 全站使用绿 + 琥珀配色，无紫色系；同屏高饱和色不超过 3 种。

## 5. 辅助结构容器（栈 / 队列）

本题是否使用栈/队列：否。

Boyer-Moore 的 `candidate`/`count` 是标量而非容器，按「泳道卡片 + 标注」表达：
`candidate 候选（票数归零时换成当前元素）`、`count 票数（同值 +1，异值 −1）`。
哈希计数的计数格是哈希表条目，按底部网格追加绘制，每格 id 为 `bucket-{value}`，
首次出现的值新开一格（入场动画），已有值原地更新 `n×count` 文本，位置不重排。

## 6. 箭头与标注规范

| 项目 | 规则 |
| --- | --- |
| 箭头文字 | 每条箭头都带 `text`：`候选换成 3`、`3 同票 +1`、`2 抵消 −1`、`3 计数 → 2` |
| 箭头走向 | 数组槽位下沿起笔，`curve = 30–36` 弧线绕开索引标签 |
| 标注文字 | `text` 说明是什么（`candidate 候选`、`多数门槛`），`detail` 说明下一步 |
| 标注位置 | 由 `render/labels.ts` 按标签尺寸 + 节点半径 + 14px 间距计算，不写死偏移 |
| 层级 | 容器 < 边 < 箭头 < 节点 < 标签 |

## 7. 布局、空间预算与坐标（稳定布局）

**画布优先**：1366×768 下 header + 输入 + 页签 + 控制栏 ≤26% 视口高，画布卡片 ≥62%、SVG ≥50%；
1920×1080 下分别为 22% / 76% / 66%（E2E-001 实测）。

- 逻辑画布 `1200 × 720`：数组位于 `y = 210`，中心 `x = 470`；
  横向节距 `pitch` ≤9 个元素时取 `max(104, 760/(n-1))`（最多 220px），更多元素时取 `760/(n-1)` 且不小于 46px，
  节点半径上限 28px，保证间距 ≥ `2r + 16`，同时让少数元素也能铺满画布宽度。
- 右侧泳道 `x = 950`，Boyer-Moore 三段纵坐标 200 / 380 / 560；哈希计数的门槛卡放在 `(1120, 560)`
  与底部计数网格拉开横向与纵向跨度。
- 计数格网格：起点 `(110, 460)`，列距 105、行距 110，8 列；按首次出现顺序追加。
- 稳定 ID 规则：数组 `a{index}`，泳道 `candidate/count/result/threshold`，计数格 `bucket-{value}`，
  排序解法中各元素的横坐标 = 当前名次 × pitch。
- 镜头策略：默认全览；用户手动缩放/平移后本次播放不再自动移动（d3.zoom 缩放层）。

内容占据绘图区 ≥60% 宽、≥50% 高：数组占 x≈110–830，右侧泳道延伸到 x≈950，底部有计数网格。

## 8. 教学层

- 步骤标题：`Step N / 总数：步骤标题`（画布标题行）
- 操作徽标：`step.operation` 渲染为中文徽标（初始化/读取/插入/命中/比较/交换/访问/返回）
- 解说：`narration` 使用「动作 + 对象 + 原因/结果」，1–2 句，相邻步骤不重复
- 指标：`frame.metrics` 固定 3 个（已扫描、count/不同值/交换次数、多数门槛）
- 代码同步：每步 1–3 个 `anchorIds`，变量旁注展示 2–4 个关键变量（`i/x/candidate/count` 等）

## 9. 无障碍

`prefers-reduced-motion: reduce` 时所有 JS 过渡时长归零（`motionDuration` 返回 0），
CSS 过渡与脉冲动画通过媒体查询关闭；状态、解说、图例、代码高亮仍完整更新。

## 10. 验收清单

- [x] 相邻步骤位置稳定，无整屏重绘闪烁（单测断言 ≥60% 坐标不变）
- [x] 每步只有一个焦点，旧焦点转 `visited`
- [x] 每步有 `operation` 徽标与独立解说
- [x] 图例始终可见且跨步骤稳定
- [x] 代码高亮、变量旁注、画布、解说四者同步
- [x] 1x 播放节奏可读；3x 播放过渡不排队、不闪回
- [x] 随机跳步、快速切换解法后画面与目标步骤一致且无残留元素（`exitCleanup` 单测 + 浏览器实测）
- [x] reduced motion 下信息完整
- [x] 无紫色、无重叠、无箭头穿过节点中心
- [x] 哈希计数格按需入场、原地更新，不重排已有格子
- [x] 每条箭头有语义文字，每个标注都能解释「是什么/下一步」
