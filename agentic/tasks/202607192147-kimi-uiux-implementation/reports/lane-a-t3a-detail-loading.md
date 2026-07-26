# Lane A / T3-A：Codeset 详情加载壳同构（D4 + P07 #2）

- 执行者：Kimi Code K3
- 分支：`feat/202607192147-kimi-uiux-lane-a-t3a-detail-loading`
- 日期：2026-07-20

## 护栏

```
pwd → /home/quboliu/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel-wt-uiux-a-content
git branch --show-current → feat/202607192147-kimi-uiux-lane-a-t3a-detail-loading
git rev-parse HEAD → d1c3bbe3870cdd6b022465a75bc89ff01204f210
git status --short → （空，tracked worktree 干净）
```

全部符合预期。未创建/链接/安装 `node_modules`，未跑 build/typecheck/lint/test，未触碰 `main`、端口、容器、messages、测试、package/lockfile、共享全局组件，未用 subagent。

## 两套旧骨架与成品格局对账（只读源码证据）

- 旧 route `loading.tsx`：`data-testid="codeset-detail-loading"` 容器内为「标题条（h-6 w-48）+ 三卡（`md:grid-cols-3` 三张 h-32 卡）+ 大块（min-h-[320px] flex-1）」。确认与 prompt 描述一致；「三卡」在成品 UI 中不存在。
- 旧客户端 `page.tsx` `projectLoading` 分支：`max-w-[1600px]` 网格，左为 `Skeleton h-[720px]` 大块，右为 340px 列内 8 条 h-14 行。确认与 prompt 描述一致；固定 720px 与成品高度链不符。
- 成品 `ProfileCardReader`（`ProfileCardReader.tsx:123-131`）：默认 `outlineOpen/sourceOpen` 均为 true，lg 网格为 `--profile-grid-cols: 260px minmax(0,1fr) 320px`；根为 `grid h-full min-h-0 grid-cols-[minmax(0,1fr)] ... lg:grid-cols-[var(--profile-grid-cols)]`，左右 aside 均 `hidden lg:flex`，即 <lg 只显示中央文章列。中央列为 `ProfileDocumentHeader` 文档头 + `ProfileMarkdownArticle`（默认 `max-w-[820px]` 文章宽）。

结论：两套旧骨架与成品三轨阅读格局完全不同构，统一替换为单一共享壳。

## 唯一共享件与两个调用点

新建 `src/app/(dashboard)/codesets/[id]/_components/CodesetDetailLoadingShell.tsx`：

- `'use client'` + `useI18n()`，aria-label 取自 `t('projectOverview.loadingAriaLabel')`（六语 key 由 Codex 后续补；`t()` 在 key 缺失时回退为 key 本身，不内联任何中英文分支）。
- 根节点保留 `data-testid="codeset-detail-loading"`，加 `role="status" aria-busy="true" aria-label={...}`；内部全部装饰性骨架位于 `aria-hidden="true"` 容器内。
- 唯一格局：基础 `grid-cols-[minmax(0,1fr)]` 单列；`lg:grid-cols-[260px_minmax(0,1fr)_320px]`。左 outline 轨、右 source files 轨均 `hidden lg:flex lg:flex-col`，中央文章列始终显示，移动端不存在 260/320px 残留宽度。
- 中央列含文档头轮廓（h-10 头部条 + 右侧三个控件占位）与 `max-w-[820px]` 居中标题/段落线；左轨为缩进式 outline 线，右轨为图标+文件行，形似 source files。无「三卡」。
- 脉冲全部使用 `motion-safe:animate-pulse`，无无条件 `animate-pulse`；reduced-motion 下自然静止。
- 高度链 `h-full min-h-0`，无固定 720px。

调用点（仅两处）：

1. `src/app/(dashboard)/codesets/[id]/loading.tsx`：只 import 并渲染 `<CodesetDetailLoadingShell />`。
2. `src/app/(dashboard)/codesets/[id]/page.tsx` `projectLoading` 分支：只渲染 `<CodesetDetailLoadingShell />`；删除已无用的 `Skeleton` import，新增 `CodesetDetailLoadingShell` import。

## 响应式 / a11y / reduced-motion 证据

- 桌面（≥lg）：三轨 260 / minmax(0,1fr) / 320，与成品默认展开格局一致。
- 移动（<lg）：`hidden` 使左右轨不渲染，根网格退化为 `grid-cols-[minmax(0,1fr)]` 单列，仅中央文章列，无固定轨宽残留。
- a11y：`role="status" aria-busy="true"` + 文案化 `aria-label`；骨架容器 `aria-hidden="true"`，读屏只感知一条状态提示。
- reduced-motion：所有脉冲类均带 `motion-safe:` 前缀，reduced-motion 下静止。

以上为依据类名与成品源码对账的静态证据；本 worktree 无 `node_modules`，未做浏览器实测（护栏禁止），运行时验证由 Codex 全量门禁完成。

## 零改动确认

- `useQuery`、轮询 `refetchInterval`、`profileCardMutation`、`!project` 的 not-found 红框分支、SourceUploadCard、ProfileEmptyState、ProfileCardReader 业务分支均未触碰。
- 数据契约零改动：无 API、queryKey、类型变更。
- messages、测试、共享组件、package/lockfile 零改动。

## 自检

串行执行：

```
git diff --check → （无输出，通过）
git status --short → 仅白名单内 1 新建 + 2 修改 + 本报告
```

变更文件清单：

- 新增 `src/app/(dashboard)/codesets/[id]/_components/CodesetDetailLoadingShell.tsx`
- 修改 `src/app/(dashboard)/codesets/[id]/loading.tsx`
- 修改 `src/app/(dashboard)/codesets/[id]/page.tsx`
- 新增 `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-a-t3a-detail-loading.md`（本报告）

## 最终 status

**DONE**。白名单内实施完成，`git diff --check` 通过，worktree 无越界变更；测试与全量门禁留待 Codex。

## Codex 独立审计

> 本节由 Codex 在 Kimi session `session_c36c717f-8149-4d67-b4b8-11198c10be6b` exit 0 后追加。

- 逐行对照 `ProfileCardReader` 成品格局、route loading 与 `projectLoading` 分支：Kimi 的单一共享壳确实保持 `data-testid`，在 lg 对齐 `260px/minmax/320px`，在 `<lg` 只保留中列；无固定 720px、无三卡、无无条件 pulse。查询、轮询、mutation 与 not-found 分支的 diff 均为零。生产代码无需纠正。
- Codex 在六语 messages 各新增且只新增 `projectOverview.loadingAriaLabel`；Node 深比较确认每语 1/1 目标 leaf 非空，旧 leaf 零改动。
- 新增 `src/__tests__/codeset-detail-loading.test.tsx`，覆盖三栏/移动单列类、status/busy/label、只有 `motion-safe:animate-pulse`、route testid 兼容，以及 route 与客户端 query 分支渲染完全相同 markup。首轮 1/3 失败是测试中 Tailwind 方括号 CSS selector 在 jsdom 无效，生产代码未改；改用 `classList.contains` 后最终 **1 file/3 tests 全绿**。
- `npm run typecheck` 通过；三个生产文件+新测试 ESLint 0 error/0 warning；`git diff --check` 通过。验证期间只短暂将本 worktree `node_modules` 链接到 Lane C 的独立依赖树，严格串行验证后已精确 `unlink`，package/lockfile 零改动。
- 完整 gate 将在 T3-A/T3-B 合并后用独立依赖 Lane 串行执行，本报告不提前声称全量通过。
