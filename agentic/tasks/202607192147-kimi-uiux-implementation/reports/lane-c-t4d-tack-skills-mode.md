# Lane C · T4-D `/tack/skills` mode 单一真源 实施报告

- 批次：T4-D / P33 #2（mode 单一真源）
- 分支：`feat/202607192147-kimi-uiux-lane-c-t4d-tack-skills-mode`
- 基线：`7c9fb074`（+ 本地准备 commit `753c352`，仅含本 prompt 日志）
- 日期：2026-07-20

## 写入文件清单

- `src/app/(dashboard)/tack/skills/page.tsx`（修改）
- `src/__tests__/tack/skills-page.test.tsx`（修改）
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t4d-tack-skills-mode.md`（本报告，新建）

未改 `messages/*.json`（无新增文案）；未改 `src/app/(dashboard)/tack/workflows/page.tsx`（属 T6-H）。

## mode 派生规则

- 定义白名单类型 `SkillMode = 'all' | 'freeform' | 'strategy'`。
- 内层 `TackSkillsContent` 中 `const mode = deriveSkillMode(searchParams.get('mode'))`：
  - `'freeform'` → `freeform`
  - `'strategy'` → `strategy`
  - 其它任何值（含 `'all'`、空值、未知值如 `bogus`）→ `all`
- `deriveSkillMode` 是纯函数，位于 `page.tsx` 顶部；`useSearchParams` 只在 `<Suspense>` 内层使用，默认导出为壳组件 `TackSkillsPage`，fallback 为 `CardSkeleton` 网格（6 个）。

## Pill 点击 href 构造

- `handleModeChange(value)`：
  - 以 `new URLSearchParams(searchParams.toString())` 复制当前全部 query；
  - `all` → `params.delete('mode')`；`freeform`/`strategy` → `params.set('mode', value)`；
  - 剩余 query 非空则 `router.replace('/tack/skills?<query>', { scroll: false })`，为空则 `router.replace('/tack/skills', { scroll: false })`。
- 其它 query 参数（如 `foo=bar`）原样保留，仅更新/删除 `mode`；`URLSearchParams` 保序，`mode` 既有键位置不变。

## 为什么没有同步 effect / 没有独立 mode state

- mode 的唯一真源是 URL：渲染时直接从 `useSearchParams` 白名单派生，Pill 点击只改 URL（`router.replace`），URL 变化驱动下一次渲染的派生值，形成单向数据流。
- 因此不需要 `useState` 保存 mode，也不需要 `useEffect` 做 URL ↔ state 双向同步——同步 effect 会引入双真源与渲染后闪烁/循环 replace 风险。非法 mode 只靠派生回落 `all` 显示，render 后不会自动 replace（有测试钉住：`mode=bogus` 渲染完成后 `replace` 零调用）。
- 不再使用 `window.location.search` 初始化，测试也不依赖真实 location（`next/navigation` 全部 mock）。

## 页面语义保持

- `freeformSkills` 名称保留（现表示「当前 mode 下的技能集合」）；`modeCounts` 仍从全部 skills 计算；category/namespace/search 逻辑、`Pill` active/count、ErrorState/EmptyState/AssetGrid 行为均未改动。
- 未实施 P33 #3—#6 或 T6-F 的详情 disclosure / SearchInput / built-in facet。

## 验证结果

- `npm run test -- src/__tests__/tack/skills-page.test.tsx`：10/10 通过（新增 9 项：默认 all、非法回落、`mode=freeform`、`mode=strategy`、strategy Pill replace 保留其它参数、freeform Pill replace、all Pill 删 mode 保留其它参数、all Pill 仅 mode 时回落裸路径、非法 mode 无自动 replace；保留既有 retryable error 测试）。
- `npm run typecheck`：通过（无输出）。
- `npx eslint src/app/(dashboard)/tack/skills/page.tsx src/__tests__/tack/skills-page.test.tsx`：通过（无输出）。
- `git diff --check`：通过。
- 自检分项结果：
  - 源码/测试扫描（`window.location`、`setMode(`、`useState<.*mode`、`useEffect(`，目标 `page.tsx` 与 `skills-page.test.tsx`）：零命中——无 location 初始化、无独立 mode state、无同步 effect。
  - 报告占位符扫描（未解决占位标记与残缺表述）：零命中。
  - 报告行文中出现的 `T4-D` 字样及被引用的 grep pattern 文本属预期说明文字，非扫描缺陷。

## 边界声明

- 未部署、未启动/停止任何服务、未触碰 `:3000`；未执行 Docker。
- 未切回/合并/rebase/reset/push main；全部改动限于本 lane 分支工作区。
- 未修改 package/lockfile、OpenAPI、Studio、后端、Docker、部署文件。
- 未实施 T6-F / T6-H 后续范围（workflows 页、`SkillCard` disclosure、SearchInput、built-in facet 均未动）。

## 偏差披露

- 无读写范围偏差；无失败命令；一次通过，无修复过程。
- 轻微实现说明：测试夹具用 `as unknown as Skill` 构造（`Skill` 为 openapi gen 类型，测试只消费页面实际使用字段），不影响运行时行为。
