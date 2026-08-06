# 03 方案设计

## 候选方案

### 方案 A：只保留现有散函数

不新增 helper，只在调用点继续分别调用 label、description、icon、subtitle。

优点：零改动。

缺点：调用方仍拼装 kind 展示规则，`referencePresentation` Module 偏浅。

### 方案 B：新增 `referenceKindPresentation`

在 `referencePresentation.tsx` 增加一个 helper：

```ts
referenceKindPresentation(referenceKinds, kind, options?)
```

返回：

- `kind`
- `label`
- `description`
- `tone`
- `icon`

调用方可指定 icon fallback className，仍允许 registry icon 优先。`candidateSubtitle` 保持独立，因为它面向候选 item，不只是 kind。

优点：kind 展示规则集中，调用方 Interface 变小，现有视觉可保持不变。

缺点：需要轻微调整两个 UI 文件的变量组织。

### 方案 C：抽 React row/card 组件

把 MentionPopover row、BrowseModal sidebar/list row 抽成共享组件。

优点：复用更多 JSX。

缺点：两个 UI 的布局语义不同，抽组件会把样式差异塞进 props，容易形成浅 Module。

## 最终方案

采用方案 B。

## 实施切片

1. 在 `referencePresentation.tsx` 新增 `ReferenceKindPresentation` 类型和 `referenceKindPresentation` helper。
2. `BrowseModal` sidebar、list、preview 改用 presentation model。
3. `MentionPopover` reference row 改用 presentation model。
4. 更新 `composer-reference-presentation.test.tsx` 覆盖 helper。

## 兼容性

- `referenceKindLabel`、`referenceKindDescription`、`referenceKindTone`、`referenceKindIcon` 保留，避免影响已有调用和测试。
- 结构化 `ComposerReference` 不变。
- visual className 默认值与原调用保持一致。

## 回滚方案

无数据库和 API 变更。若出现 UI 回归，回滚本 commit 即可恢复原调用方式。

## 验证方案

- `cd web/app && npm test -- --runInBand` 如 Vitest 不支持该参数则改跑目标测试。
- `cd web/app && npm test -- src/__tests__/components/composer-reference-presentation.test.tsx src/__tests__/components/composer-browse-modal.test.tsx src/__tests__/components/composer-candidates.test.ts`
- `git diff --check`
- `docker compose -f deployments/docker-compose.yml up -d --build web`
- 前端可达检查。
