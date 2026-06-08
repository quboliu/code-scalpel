# 03 方案设计：Reference Presentation Catalog

## 候选方案

### 方案 A：只抽 `kindFallbackIcon`

把 `BrowseModal` 的 fallback icon 函数搬到共享文件。

优点：改动很小。
缺点：description、tone、subtitle、diagram engine policy 仍然散落，Module 太浅。

### 方案 B：新增 Reference Presentation Catalog（采用）

新增 `referencePresentation.tsx`，集中：

- `referenceKindLabel(referenceKinds, kind)`
- `referenceKindIcon(referenceKinds, kind)`
- `referenceKindDescription(kind)`
- `referenceKindTone(kind)`
- `candidateSubtitle(item)`
- `isRenderableDiagramEngine(engine)`

优点：一个 kind 的展示规则集中，BrowseModal / MentionPopover / ReferenceTray 的职责更清楚。
缺点：新增 Module 需要维护 ReactNode icon fallback，因此文件需为 `.tsx`。

### 方案 C：把 presentation 规则塞进 `ReferenceKindConfig`

扩展 registry，让每个 surface 声明 description、tone、subtitle mapper。

优点：所有信息从 registry 注入。
缺点：会扩大公共接口，并把通用规则推回 surface，违背收敛目标。

## 最终方案

采用方案 B。新增 Reference Presentation Catalog，保留 `ReferenceKindConfig.icon` 优先级，fallback icon / description / tone 由 Module 统一提供。`BrowseModal`、`MentionPopover`、`ReferenceTray` 分别只处理自己的布局和事件。

## Interface

```ts
referenceKindLabel(referenceKinds, kind): string
referenceKindIcon(referenceKinds, kind): ReactNode
referenceKindDescription(kind): string
referenceKindTone(kind): string
candidateSubtitle(item): string | undefined
isRenderableDiagramEngine(engine): engine is GraphEngine
```

## 实施切片

### Slice 1：文档与 Module

- 建立任务文档。
- 新增 `referencePresentation.tsx`。
- 导出 presentation helper。

### Slice 2：Adapter 瘦身

- `BrowseModal` 移除本地 fallback icon、description、diagram engine policy、列表 subtitle 规则。
- `MentionPopover` 移除本地 label/icon/subtitle 规则。
- `ReferenceTray` 移除本地 tone/icon 规则。

### Slice 3：测试

- 新增 `composer-reference-presentation.test.tsx`。
- 保留既有 BrowseModal 测试，确认图源仍优先 GraphRenderer。

## 兼容性

- 不改 `ComposerRegistry` 与 `ReferenceKindConfig`。
- 不改候选 payload、结构化引用、后端 resolver。
- UI 文案保持现状；只是移动到共享 Module。

## 回滚方案

若新 Module 出现问题，回滚本任务 commit 即可恢复三个 Adapter 的本地规则。没有数据迁移或 API 兼容问题。

## 验证方案

- `cd web/app && npx vitest run src/__tests__/components/composer-reference-presentation.test.tsx src/__tests__/components/composer-browse-modal.test.tsx src/__tests__/components/composer-candidates.test.ts`
- `cd web/app && npx tsc --noEmit`
- `git diff --check`
