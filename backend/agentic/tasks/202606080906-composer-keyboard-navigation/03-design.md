# 方案设计

## 候选方案

### 方案 A：保持现状，只补端到端验证

- 做法：不抽 module，只用 puppeteer 验证方向键、Esc、Enter。
- 优点：改动少。
- 缺点：键盘规则仍藏在 `Composer.tsx`，测试不够聚焦；后续修改快捷键仍需进入大组件。

### 方案 B：抽出键盘 navigation hook + 小纯函数

- 做法：新增 `useComposerKeyboardNavigation.ts`，集中 `highlight` state、clamp、移动和 keydown 处理。
- 优点：interface 小，`Composer.tsx` 只提供 mode、候选数、选择/关闭/提交回调；核心规则可单测。
- 缺点：新增一个 module，需要避免把候选查询和弹层渲染塞进去。

### 方案 C：抽出完整 popover state machine

- 做法：把 trigger、highlight、browseOpen、候选选择全部放入状态机。
- 优点：理论上最完整。
- 缺点：本切片过大，会把触发解析、引用选择、命令选择重新耦合，风险高。

## 最终方案

采用方案 B。新增 `useComposerKeyboardNavigation.ts`：

- `clampComposerHighlight(highlight, activeCount)`：把 highlight 限制在合法范围。
- `moveComposerHighlight(highlight, activeCount, delta)`：按方向移动并 clamp。
- `useComposerKeyboardNavigation(...)`：拥有 `highlight` state 和 `handleKeyDown`。

`Composer.tsx` 只负责：

- 计算当前模式：`trigger?.type ?? null`。
- 计算当前候选数量。
- 把 `selectReferenceCandidate`、`selectCommandRow`、`setTrigger(null)`、`onSubmit` 注入 hook。
- 把 hook 返回的 `highlight` 传给 `MentionPopover`。
- 把 hook 返回的 `handleKeyDown` 传给 textarea。

## 实施切片

1. 新增 `useComposerKeyboardNavigation.ts`。
2. 修改 `Composer.tsx` 使用新 hook，删除本地 `highlight` state、clamp effect 与内联 keydown 逻辑。
3. 从 `index.ts` 导出 hook 与纯函数。
4. 新增 `composer-keyboard-navigation.test.tsx`。
5. 跑目标测试与构建。
6. 重建 `frontend` 容器，并在真实 `/workbench/doc` 验证 Esc 和方向键选择命令。

## 变更点

- `web/app/src/components/composer/useComposerKeyboardNavigation.ts`
- `web/app/src/components/composer/Composer.tsx`
- `web/app/src/components/composer/index.ts`
- `web/app/src/__tests__/components/composer-keyboard-navigation.test.tsx`

## Interface 与数据结构

不新增后端接口，不改变现有 props 或请求响应。

新增前端内部 interface：

```ts
type ComposerKeyboardMode = '@' | '/' | null

type UseComposerKeyboardNavigationOptions = {
    mode: ComposerKeyboardMode
    activeCount: number
    onClose: () => void
    onSelectReference: (index: number) => void
    onSelectCommand: (index: number) => void
    onSubmit: () => void
}
```

返回：

```ts
{
    highlight: number
    handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>): void
}
```

## 兼容性

- `ArrowDown` / `ArrowUp` 继续只在 trigger 打开时消费。
- `Esc` 继续只在 trigger 打开时关闭浮层。
- `Enter` / `Tab` 在 trigger 打开且有候选时继续选择当前候选。
- `@` 模式选择引用，`/` 模式选择命令。
- 普通 `Enter` 继续提交，`Shift+Enter` 不提交。
- IME composition 期间继续不提交、不选择、不移动。

## 回滚方案

如发现键盘行为回归，可回滚本任务 commit。由于不改数据结构、不改 API、不改部署脚本，回滚只影响前端代码与任务文档。

## 验证方案

- 单测：
  - `npm test -- src/__tests__/components/composer-keyboard-navigation.test.tsx ...`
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
  - 输入 `@`，按 `Esc`，确认浮层关闭。
  - 输入 `/`，按 `ArrowDown` 后 `Enter`，确认第二条命令被选择并落 command chip。
  - 收集 console error，要求为 0。
