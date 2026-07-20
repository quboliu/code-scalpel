# Kimi K3 执行包：Lane B / T3-B Graph 加载壳与视图切换骨架（production-only）

你是 Kimi Code K3，由 Codex 主导、监督和最终验收。本包只实施 D5 + P10 #7 canonical，绝不触碰 `main`、线上容器或 `:3000`。

## 0. 护栏

开始时执行并在报告记录：

```bash
pwd
git branch --show-current
git rev-parse HEAD
git status --short
```

预期：

- cwd：`/home/quboliu/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel-wt-uiux-b-workspaces`
- branch：`feat/202607192147-kimi-uiux-lane-b-t3b-graph-loading`
- start HEAD：`d1c3bbe3870cdd6b022465a75bc89ff01204f210`
- tracked worktree 必须干净；本 worktree 没有 `node_modules`，不得创建、链接或安装依赖。

任一不符立即停止，只报告。

禁止：commit/push/merge/rebase/stash；任何服务、端口、容器、部署；后端/设计参照/实验室/归档；messages、测试、package/lockfile、视图内部组件；build/typecheck/ESLint/Vitest/npm install；subagent；`pkill -f` / `pgrep -f`。不得重读完整 403 KB 冻结评审文档，本 prompt 已提供完整实施契约。

## 1. 只读源码证据

只定向读：

- `src/app/(dashboard)/codesets/[id]/graph/loading.tsx`
- `src/app/(dashboard)/codesets/[id]/graph/page.tsx`
- `src/app/(dashboard)/codesets/[id]/layout.tsx` 中 graph topbar 片段
- `src/lib/i18n.tsx`

先在报告确认：当前 route loading 假设 `280px + 1fr` Explorer 左轨；三个 `next/dynamic(..., { ssr:false })` 均落到居中 `animate-spin` 的 `GraphPageLoading`；深链 map/cards 因此先看到错误形状。

## 2. 唯一写白名单

只允许新建：

- `src/app/(dashboard)/codesets/[id]/graph/_components/GraphLoadingShell.tsx`
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-b-t3b-graph-loading.md`

只允许修改：

- `src/app/(dashboard)/codesets/[id]/graph/loading.tsx`
- `src/app/(dashboard)/codesets/[id]/graph/page.tsx`

其他任何路径变更都是越界。

## 3. 单一推荐实现

### A. 唯一 `GraphLoadingShell`

1. 新组件使用 `'use client'` 和 `useI18n()`，自己读 `t('graph.loadingAriaLabel')`；Codex 后续补六语 key。不得内联中英文。
2. 导出 `type GraphLoadingVariant = 'shell' | 'graph' | 'map' | 'cards'`，组件 prop `variant` 默认为 `'shell'`。根节点保持 `data-testid="codeset-graph-loading"`，新增 `data-loading-variant={variant}`、`role="status" aria-busy="true" aria-label={...}`；装饰区 `aria-hidden="true"`。
3. 所有 variant 共用一个中性亮色壳：顶部工具条轮廓 + **全宽画布**，`h-full min-h-[520px]`。不得有 `grid-cols-[280px_1fr]`、固定左轨或移动端 280px 假设。
4. 动效只用 `motion-safe:animate-pulse`，删除居中 `animate-spin`；reduced-motion 下静止。
5. variant 只改全宽画布内部的轻量轮廓：
   - `shell`：中性大画布占位，route 完全不猜视图。
   - `graph`：亮色中性节点/连线轮廓，仍无固定左轨。
   - `map`：亮色地图道路/区块轮廓。
   - `cards`：亮色卡片阵列，不得暗金、全屏黑闪或修改 Cards 成品主题。

### B. route 与 dynamic chunk 全部同源

- route `loading.tsx` 只渲染 `<GraphLoadingShell variant="shell" />`。
- `page.tsx` 保留薄封装 `GraphPageLoading({ variant })`，其唯一职责是返回 `<GraphLoadingShell variant={variant} />`。
- MapLibre dynamic loading 传 `map`，Cards 传 `cards`，Explorer 传 `graph`。不得三者再共用一个无视图信息的 spinner。
- 不改 URL `?view=` 归一化、dynamic import 路径/`ssr:false`、ErrorBoundary、resetKeys、id 解析或任何 Explorer/Map/Cards 内部代码。

## 4. 报告与自检

报告必须包含：护栏；三层旧 loading 事实；单一 shared source 与四 variant 映射；无 280px/无 spinner/亮色 cards、a11y、reduced-motion 证据；明确 dynamic/ErrorBoundary/URL 零改动；最终 status。

只串行执行：

```bash
git diff --check
git status --short
```

不得因没有 `node_modules` 而安装依赖或跳出白名单；Codex 会做测试与全量门禁。
