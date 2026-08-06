# 方案设计

## 候选方案

### 方案 A：保持现状，只补端到端验证

- 做法：继续在 `Composer.tsx` 中直接维护 `trigger` 与 `browseOpen`。
- 优点：改动少。
- 缺点：状态转换仍散落，测试不聚焦；后续新增 overlay 行为时容易遗漏关闭路径。

### 方案 B：抽出 overlay state reducer + hook

- 做法：新增 `useComposerOverlayState.ts`，用纯 reducer 描述 `{trigger, browseOpen}` 的状态转换，再提供 hook action。
- 优点：状态转换可直接测试；`openBrowseAll` 关闭 trigger 的规则集中；`Composer.tsx` 只消费 action。
- 缺点：新增一个 module，需要避免把候选查询、键盘 navigation 或选择逻辑塞进去。

### 方案 C：抽出完整 Composer 状态机

- 做法：把 trigger、browse、keyboard、reference selection、command selection 全部放进一个状态机。
- 优点：状态集中度最高。
- 缺点：本切片过大，会重新耦合已抽出的 module，风险高。

## 最终方案

采用方案 B。新增 `useComposerOverlayState.ts`：

- `ComposerOverlayState`：`{trigger: ComposerTrigger, browseOpen: boolean}`。
- `reduceComposerOverlayState(state, action)`：纯状态转换。
- `useComposerOverlayState()`：提供 `trigger`、`browseOpen`、`refreshTrigger`、`closeTrigger`、`openBrowseAll`、`closeBrowseAll`。

`Composer.tsx` 继续负责：

- 用 `trigger` 驱动 `useCandidates`、`useCommands`、`MentionPopover`、键盘 mode。
- 在确认引用/命令后调用 `closeTrigger`。
- 把 `openBrowseAll` 传给 `MentionPopover`。
- 把 `closeBrowseAll` 传给 `BrowseModal`。

## 实施切片

1. 新增 `useComposerOverlayState.ts`。
2. 修改 `Composer.tsx` 使用新 hook，删除本地 `trigger`、`browseOpen` state 与内联 `refreshTrigger`。
3. 从 `index.ts` 导出 hook、reducer 与类型。
4. 新增 `composer-overlay-state.test.tsx`。
5. 跑目标测试与构建。
6. 重建 `frontend` 容器，并在真实 `/workbench/doc` 验证 `@` → “Browse all…” → 关闭模态路径。

## 变更点

- `web/app/src/components/composer/useComposerOverlayState.ts`
- `web/app/src/components/composer/Composer.tsx`
- `web/app/src/components/composer/index.ts`
- `web/app/src/__tests__/components/composer-overlay-state.test.tsx`

## Interface 与数据结构

不新增后端接口，不改变现有 props 或请求响应。

新增前端内部 state：

```ts
type ComposerOverlayState = {
    trigger: ComposerTrigger
    browseOpen: boolean
}
```

hook 返回：

```ts
{
    trigger: ComposerTrigger
    browseOpen: boolean
    refreshTrigger(text: string, caret: number): void
    closeTrigger(): void
    openBrowseAll(): void
    closeBrowseAll(): void
}
```

## 兼容性

- 输入 `@` / `/` 后继续按既有解析规则打开候选浮层。
- 不满足触发规则时继续关闭内联浮层。
- Esc、确认引用、选择命令继续关闭内联浮层。
- 点击“浏览全部”继续打开 BrowseModal，并关闭内联浮层。
- 关闭 BrowseModal 后继续回到原页面。

## 回滚方案

如发现 overlay 行为回归，可回滚本任务 commit。由于不改数据结构、不改 API、不改部署脚本，回滚只影响前端代码与任务文档。

## 验证方案

- 单测：
  - `npm test -- src/__tests__/components/composer-overlay-state.test.tsx ...`
- 构建：
  - `npm run build`
- 部署：
  - `docker compose -f deployments/docker-compose.yml up -d --build frontend`
- 服务检查：
  - `docker ps`
  - `curl -fsS -I http://localhost:3000`
  - `curl -fsS http://localhost:8080/health`
- 前端症状级验证：
  - 用 puppeteer 打开真实 `/workbench/doc`。
  - 输入 `@`，确认内联候选浮层出现。
  - 点击“Browse all…”。
  - 确认内联浮层关闭、BrowseModal 打开。
  - 关闭 BrowseModal，确认模态消失。
  - 收集 console error，要求为 0。
