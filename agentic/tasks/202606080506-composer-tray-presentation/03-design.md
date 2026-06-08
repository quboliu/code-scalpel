# 03 方案设计

## 候选方案

### 方案 A：不改 `ReferenceTray`

继续直接调用 `referenceKindTone` 和 `referenceKindIcon`。

优点：零改动。

缺点：已选中状态仍绕过共享 presentation model，kind 展示规则不完整收敛。

### 方案 B：`ReferenceTray` 使用 `referenceKindPresentation`

在 `ReferenceTray` map 内为每个 ref 计算：

```ts
const presentation = referenceKindPresentation(referenceKinds, ref.kind, {
  iconClassName: 'h-3 w-3',
})
```

chip className 使用 `presentation.tone`，icon 使用 `presentation.icon`。

优点：最小改动，保留 DOM 结构，同时让候选态、浏览态、已选中态共享同一 kind presentation。

缺点：每个 ref 渲染时会构造一个轻量对象；数量很小，可接受。

### 方案 C：抽 `ReferenceChip` 组件

把 chip JSX 抽成新组件，内部消费 presentation。

优点：可以进一步隔离 JSX。

缺点：目前只有 `ReferenceTray` 一个调用点，抽组件会形成浅 Module。

## 最终方案

采用方案 B。

## 实施切片

1. `ReferenceTray` 改为 import `referenceKindPresentation`。
2. 替换直接 `referenceKindTone` / `referenceKindIcon` 调用。
3. 新增 `composer-reference-tray.test.tsx`，覆盖 tone、registry icon、remove。
4. 跑 Composer 目标测试、前端 build、部署和真实页面验证。

## 兼容性

- `ReferenceTray` props 不变。
- chip label fallback 仍是 `ref.label ?? ref.id`。
- remove button `aria-label="移除引用"` 不变。
- `CommandChip` 不变。

## 回滚方案

无数据库和 API 变更。若出现 UI 回归，回滚本 commit 即可。

## 验证方案

- `cd web/app && npm test -- src/__tests__/components/composer-reference-presentation.test.tsx src/__tests__/components/composer-reference-tray.test.tsx src/__tests__/components/composer-browse-modal.test.tsx`
- `cd web/app && npm run build`
- `git diff --check`
- `docker compose -f deployments/docker-compose.yml up -d --build frontend`
- 使用 `frontend-verify` 在真实 `/workbench/doc` 输入 `@`、选择一个引用，确认 tray chip 出现且 console error 为 0。
