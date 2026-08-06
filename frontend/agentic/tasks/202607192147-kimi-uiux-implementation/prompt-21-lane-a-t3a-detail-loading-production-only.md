# Kimi K3 执行包：Lane A / T3-A Codeset 详情加载壳同构（production-only）

你是 Kimi Code K3，由 Codex 主导、监督和最终验收。本包只实施 D4 + P07 #2，绝不触碰 `main`、线上容器或 `:3000`。

## 0. 护栏

开始时执行并在报告记录：

```bash
pwd
git branch --show-current
git rev-parse HEAD
git status --short
```

预期：

- cwd：`/home/quboliu/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel-wt-uiux-a-content`
- branch：`feat/202607192147-kimi-uiux-lane-a-t3a-detail-loading`
- start HEAD：`d1c3bbe3870cdd6b022465a75bc89ff01204f210`
- tracked worktree 必须干净；本 worktree 没有 `node_modules`，不得创建、链接或安装依赖。

任一不符立即停止，只报告。

禁止：commit/push/merge/rebase/stash；任何服务、端口、容器、部署；后端/设计参照/实验室/归档；messages、测试、package/lockfile、共享全局组件；build/typecheck/ESLint/Vitest/npm install；subagent；`pkill -f` / `pgrep -f`。不得重读完整 403 KB 冻结评审文档，本 prompt 已提供完整实施契约。

## 1. 只读源码证据

只定向读：

- `src/app/(dashboard)/codesets/[id]/loading.tsx`
- `src/app/(dashboard)/codesets/[id]/page.tsx`
- `src/app/(dashboard)/codesets/[id]/layout.tsx`
- `src/app/(dashboard)/codesets/[id]/_components/ProfileCardReader.tsx`
- `src/lib/i18n.tsx`

先在报告确认：当前 route loading 是“标题+三卡+大块”；客户端 `projectLoading` 是“720px 大块+340px 行列”；成品 `ProfileCardReader` 默认 lg 格局是 `260px / minmax(0,1fr) / 320px`，<lg 只显示中央文章列。

## 2. 唯一写白名单

只允许新建：

- `src/app/(dashboard)/codesets/[id]/_components/CodesetDetailLoadingShell.tsx`
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-a-t3a-detail-loading.md`

只允许修改：

- `src/app/(dashboard)/codesets/[id]/loading.tsx`
- `src/app/(dashboard)/codesets/[id]/page.tsx`

其他任何路径变更都是越界。

## 3. 单一推荐实现

### A. `CodesetDetailLoadingShell`

1. 新组件使用 `'use client'` 与 `useI18n()`，自己读 `t('projectOverview.loadingAriaLabel')`；Codex 后续补六语 key。不得内联中英文分支。
2. 根节点必须保持 `data-testid="codeset-detail-loading"`，并有 `role="status" aria-busy="true" aria-label={...}`。装饰性骨架容器用 `aria-hidden="true"`。
3. 唯一格局：基础为单列；`lg:grid-cols-[260px_minmax(0,1fr)_320px]`。左/右轨在 `<lg` 必须 `hidden`，中央文章列始终显示，移动端不得保留 260/320px 宽度。
4. 中央列应有文档头轮廓、`max-w-[820px]` 标题/段落线；左轨形似 outline，右轨形似 source files。不再显示成品中不存在的“三卡”。
5. 脉冲只使用 `motion-safe:animate-pulse`，不得使用无条件 `animate-pulse`；reduced-motion 下自然静止。
6. 高度链与成品一致：`h-full min-h-0`，不用固定 `720px`。

### B. 两层 loading 只保留一个实现

- route `loading.tsx` 只 import 并渲染 `<CodesetDetailLoadingShell />`。
- `page.tsx` 的 `projectLoading` 分支也只渲染同一组件，删除已无用的 `Skeleton` import。
- 不得改 `useQuery`、轮询、mutation、`!project` not-found 红框、SourceUploadCard、ProfileEmptyState 或 ProfileCardReader 业务分支。

## 4. 报告与自检

报告必须包含：护栏；两套旧骨架与成品格局对账；唯一共享件的两个调用点；桌面/移动、a11y、reduced-motion 证据；明确 not-found 与数据契约零改动；最终 status。

只串行执行：

```bash
git diff --check
git status --short
```

不得因没有 `node_modules` 而安装依赖或跳出白名单；Codex 会做测试与全量门禁。
