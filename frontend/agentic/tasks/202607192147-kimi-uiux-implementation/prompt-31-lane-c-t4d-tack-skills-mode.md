# Kimi K3 主导任务：T4-D `/tack/skills` mode 单一真源

Model/task: 你是 Kimi Code K3。本轮由你主导实现 T4-D 页面级精修；Codex 只做边界、审计和最终验收。请在当前 worktree 的新 lane 分支上完成代码、测试与报告，不要只输出设计。

## 工作目录、分支与基线

工作目录：
`/home/quboliu/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel-wt-uiux-c-ops`

必须在分支：
`feat/202607192147-kimi-uiux-lane-c-t4d-tack-skills-mode`

起点必须是集成分支 commit `7c9fb074f34ca5c9413b25ed8b106a85e8b0f8c4` 或其后续只包含本 prompt / commands 日志的本地准备 commit。

禁止：

- 不得切回、合并、rebase、reset、push main。
- 不要执行部署、Docker、服务启动/停止；不要触碰 `:3000`。
- 不要使用 subagent。
- 不要修改 package/lockfile、OpenAPI、Studio、后端、Docker、部署文件。
- 不要实施 T6-F 的详情 disclosure / SearchInput / built-in facet 等后续范围。

## 目标

实现 T4-D / P33 #2 mode 单一真源：`/tack/skills` 的执行模式筛选必须只从 URL `?mode=` 派生，Pill 点击只通过 `router.replace` 改 URL，不保留独立同步 state，不用 `window.location.search` 初始化。

## Read scope

只读取以下文件：

- `agentic/tasks/202607192147-kimi-uiux-implementation/06-kimi-implementation-plan.md` 中 T4-D / P33 相关段落。
- `agentic/tasks/202607192147-kimi-uiux-implementation/prompt-31-lane-c-t4d-tack-skills-mode.md`
- `src/app/(dashboard)/tack/skills/page.tsx`
- `src/app/(dashboard)/tack/workflows/page.tsx`（只读旧链接来源，禁止修改）
- `src/components/tack/Pill.tsx`
- `src/__tests__/tack/skills-page.test.tsx`
- `src/lib/i18n.tsx`
- `src/lib/api/types/agent.ts`（只读 `Skill` 字段）
- `messages/{en,zh,ja,ko,ru,zh-TW}.json` 中 `tack.skills` 子树（只读，除非你确实新增文案；本任务原则上不需要）

禁止读取工作区外路径，例如 `~/.kimi-code/**`。

## Write scope

只允许写以下文件：

- `src/app/(dashboard)/tack/skills/page.tsx`
- `src/__tests__/tack/skills-page.test.tsx`
- 可选：`messages/{en,zh,ja,ko,ru,zh-TW}.json`（仅当新增非空 `tack.skills` 文案；不建议）
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t4d-tack-skills-mode.md`

不要改 `src/app/(dashboard)/tack/workflows/page.tsx`，它属于 T6-H。

## 当前源码事实

- `TackSkillsPage` 目前是单一 client component，文件顶部 `'use client'`。
- 当前 mode state：
  - `useState<'all' | 'freeform' | 'strategy'>(() => { const initial = new URLSearchParams(window.location.search).get('mode') ... })`
  - 这是 `window.location.search` 初始化，不是 Next `useSearchParams` 真源。
- Pill 点击当前只 `setMode(value)`，不会更新 URL。
- 当前页面没有 `<Suspense>` 壳和内层 content 拆分。
- `Pill` 已有 `aria-pressed={active}`，本批不要修改 Pill。
- 既有测试 `src/__tests__/tack/skills-page.test.tsx` 只覆盖 query error/retry。

## 必须实现的行为

### 1. Suspense 壳 + 内层 content

- 保持文件为 client page。
- 默认导出改为壳组件，例如：
  - `export default function TackSkillsPage() { return <Suspense fallback={...}><TackSkillsContent /></Suspense> }`
  - 内层 `TackSkillsContent` 负责现有 query/filter/render。
- fallback 可以是轻量 skeleton 或现有 `CardSkeleton` 网格；必须不触碰服务/端口。
- 这样 `useSearchParams` 只在 Suspense 内层使用。

### 2. mode 只从 URL 派生

- 定义白名单类型 `SkillMode = 'all' | 'freeform' | 'strategy'`。
- 从 `useSearchParams().get('mode')` 派生：
  - `'freeform'` → `freeform`
  - `'strategy'` → `strategy`
  - 其它任何值（含 `'all'`、空值、未知值）→ `all`
- 不要再使用 `window.location.search`。
- 不要用 `useEffect` 同步 URL ↔ state。
- 不要保留 `const [mode, setMode] = useState(...)` 这种独立 mode state。

### 3. Pill 点击只 router.replace

- 点击 mode Pill 时只调用 `router.replace(...)`，不直接 set 本地 mode。
- 推荐行为：
  - `all`：删除 `mode` 参数，导航到 `/tack/skills` 或保留其它 query 后的 `/tack/skills?<others>`。
  - `freeform`：`/tack/skills?mode=freeform`
  - `strategy`：`/tack/skills?mode=strategy`
- 如果保留其它 query 参数，请确保只更新/删除 `mode`，不破坏其它参数；测试覆盖即可。
- 建议 `router.replace(href, { scroll: false })`；若类型或测试不便，可只传 href。

### 4. 既有筛选和页面语义不退化

- `freeformSkills` 名称可以保留，但它现在表示「当前 mode 下的技能集合」；若重命名请保持最小 diff。
- `modeCounts` 仍从全部 skills 计算。
- category/namespace/search 逻辑保持现有行为。
- `Pill` active/count 保持。
- ErrorState/EmptyState/AssetGrid 现有行为保持。
- 不要把 P33 #3—#6 或 T6-F 的后续工作提前做掉。

## 测试要求

扩展 `src/__tests__/tack/skills-page.test.tsx`，至少覆盖：

1. 未带 `mode` 或非法 `mode` 时，默认显示 all：freeform 与 strategy skill 都可出现。
2. `?mode=freeform` 只显示 execution_mode 为 `freeform` 的 skill。
3. `?mode=strategy` 只显示 execution_mode 为 `strategy` 的 skill。
4. 点击 `strategy` Pill 调用 `router.replace` 到带 `mode=strategy` 的 href。
5. 点击 `all` Pill 会删除 `mode` 参数（如果当前 URL 有其它参数，应保留其它参数；如你实现不保留其它参数，需要在报告里说明并给理由，但推荐保留）。
6. 非法 mode 不触发任何同步 effect，也不会在 render 后自动 replace；也就是只靠派生显示 all。
7. 既有 retryable error 测试继续通过。

测试里请 mock `next/navigation`：

- `useSearchParams`
- `useRouter`

不要依赖真实 `window.location.search`。

可运行命令：

- `npm run test -- src/__tests__/tack/skills-page.test.tsx`
- `npm run typecheck`
- `npx eslint src/app/(dashboard)/tack/skills/page.tsx src/__tests__/tack/skills-page.test.tsx`
- `git diff --check`

## 报告要求

写 `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t4d-tack-skills-mode.md`，华文，必须包含：

- 写入文件清单。
- mode 派生规则（白名单与非法值回落）。
- Pill 点击如何构造 href、如何处理 `all` 与其它 query 参数。
- 为什么没有同步 effect / 没有独立 mode state。
- 测试/typecheck/ESLint/diff-check 结果。
- 明确声明未部署、未触碰 `:3000`、未修改 main、未实施 T6-F/T6-H 后续范围。
- 如果有任何读写范围偏差、失败命令、修复过程，必须如实披露。

## 自检

完成前执行：

- `git status --short`
- `rg -n "window\\.location|setMode\\(|useState<.*mode|TODO|TBD|PLACEHOLDER|待补|同上|后续再说" src/app/(dashboard)/tack/skills/page.tsx src/__tests__/tack/skills-page.test.tsx agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t4d-tack-skills-mode.md || true`
- `git diff --check`

终端总结请给：

- session id
- 改了哪些文件
- 跑了哪些命令与结果
- 是否有偏差
- 是否仍需 Codex 补测试或纠偏
