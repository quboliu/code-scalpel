# M1 S7 前端适配设计

## 候选方案

### 方案 A：只放宽类型兼容新旧字段

优点是改动少。缺点是继续保留旧字段，无法满足 grep 零残留，也容易继续误用旧判定。否决。

### 方案 B：前端一次性切换到新契约

将类型、状态判定、范式 publish / unpublish 操作都改为新字段和新端点；仅保留 `source_kind` 的来源展示用途。符合 S7 目标，选定。

## 最终方案

- `api.ts`：替换 DiagramSet 类型字段，补齐 Document、范式、Routine 的 owner / visibility / published / fork 类型；新增范式 publish / unpublish API 方法。
- DiagramSet 资产模块与绘图 Workbench：发布状态以 `visibility === 'public'` 和 `published_version_id` 展示；builtin 只看 `source_kind`。
- Document 列表：公开性改读 `visibility`，不再从 `published_revision_id` 推断。
- 文档范式 / 图范式：在既有列表卡片上增加 publish / unpublish 按钮；用 `published_version_id` 和 `default_version_id` 判断「已发布」与「有未发布修改」。
- fork 错误：catch 分支读取 `Error.message`，优先展示后端明确错误，保留 fallback 文案。

## 实施切片

1. 类型与 API 端点适配。
2. DiagramSet / Document 状态判定替换。
3. 两类范式 publish / unpublish UI 与状态展示。
4. fork 错误提示增强。
5. TypeScript、build、grep 验证与报告。

## 接口与数据结构变化

- `published_version_no?: number | null` 删除，改为 `published_version_id?: string | null`。
- Document 类型新增或收紧 `owner_id`、`visibility`。
- 范式类型新增 `published_version_id?: string | null`，保留 `default_version_id` 作为编辑态指针。
- Routine 类型补 `forked_from_id?: string | null`。

## 兼容性与回滚

- 后端已完成一次性切换，前端无需兼容旧响应。
- 回滚方式是恢复本次前端字段与 UI 改动；不涉及后端数据。

## 验证方案

- `cd web/app && npx tsc --noEmit`
- `cd web/app && npm run build`
- `rg -n "published_version_no" web/app/src` 应零命中。
- 人工检查 `sourceKind` / `source_kind` 命中，确认只保留来源筛选、徽标、请求参数等合法用途。
