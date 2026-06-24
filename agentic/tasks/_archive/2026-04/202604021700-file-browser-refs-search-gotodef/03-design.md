# 方案设计

## 文档信息

- Task ID: `202604021700-file-browser-refs-search-gotodef`
- 日期: 2026-04-02

---

## 功能一：Find All References

### 新增组件 `references-panel.tsx`

底部面板，在编辑器区域下方展示（类似 VS Code 的"引用"面板）。

**触发方式**：
- Symbol Outline 中每个符号的右侧图标按钮
- Monaco 右键菜单 "Find All References" (Shift+F12)

**数据流**：
1. 用户选择一个实体（通过 Outline 或 Monaco 光标匹配）
2. 获取实体 ID 和 kind
3. 根据 kind 调用不同 API：
   - Function/Method → `callers(projectId, entityId)` + `callees(projectId, entityId)`
   - Variable/Field → `api.graph.analysis.impact(projectId, entityId)`
4. 将结果按文件分组，显示引用列表

**UI 设计**：
- 底部可折叠面板，高度 200px
- 标题栏：符号名 + 引用数量 + 关闭按钮
- 结果按文件分组，每组显示文件路径
- 每项显示：调用者名称、kind 图标、行号
- 点击项 → 打开文件 Tab + 跳转行

### Store 变更

新增状态：
```typescript
referencesTarget: { entityId: string; entityName: string; entityKind: string } | null
showReferences: boolean
setReferencesTarget: (target) => void
clearReferences: () => void
```

### Monaco 集成

在 `monaco-viewer.tsx` 中新增 "Find All References" action：
- keybinding: Shift+F12
- 根据光标位置匹配 declarations 中的符号
- 触发回调 `onFindReferences(entityId, entityName, entityKind)`

---

## 功能二：Search 全文检索面板

### 新增组件 `search-panel.tsx`

替换 Search 面板占位符。

**搜索方式**：
- 输入关键词，debounce 300ms 后调用 `catalogEntities` API
- 搜索所有实体类型（分多次请求或使用通用类型）
- 由于 catalogEntities 需要 `type` 参数，采用并行请求多个常用类型：Function, Method, Type, Struct, Interface, Variable, Constant

**UI 设计**：
- 搜索输入框 + 类型筛选下拉（可选）
- 结果列表：图标 + 名称 + kind 标签 + 文件路径 + 行号
- 点击结果 → 打开文件 Tab + 跳转行
- 显示总数和分页（可选，初始 50 条）
- Loading 和 Empty 状态

**简化方案**：先只搜索 Function 和 Type 两个主要类型，结果合并排序。后续可扩展。

---

## 功能三：Go to Definition 精度升级

### 后端改动

**writer.go**（两处写入位置）：
```go
// 现有
props["start_line"] = loc.GetStartLine()
props["end_line"] = loc.GetEndLine()

// 新增
props["start_column"] = loc.GetStartColumn()
props["end_column"] = loc.GetEndColumn()
```

**analysis.go EntitySummary**：
```go
type EntitySummary struct {
    // ... 现有字段
    StartColumn int `json:"start_column,omitempty"` // 新增
    EndColumn   int `json:"end_column,omitempty"`   // 新增
}
```

**analysis.go 查询**：在返回 start_line 的查询中同时返回 `e.start_column, e.end_column`。
主要影响 `GetEntityDetail` 和 `GetFileDeclarations` 两个查询。

### 前端改动

**api.ts AnalysisEntity**：
```typescript
export interface AnalysisEntity {
    // ... 现有字段
    start_column?: number  // 新增
    end_column?: number    // 新增
}
```

**monaco-viewer.tsx Go to Definition**：
- 使用 `start_column` 精确定位光标位置
- `revealPositionInCenter` 替代 `revealLineInCenter`

---

## 变更点清单

| 文件 | 操作 | 说明 |
|------|------|------|
| `pkg/graph/neo4j/writer.go` | 修改 | 写入 start_column/end_column |
| `pkg/graph/neo4j/analysis.go` | 修改 | EntitySummary 加列字段，查询返回列 |
| `web/app/src/lib/api.ts` | 修改 | AnalysisEntity 加 start_column/end_column |
| `web/app/src/components/file-browser/references-panel.tsx` | 新增 | 引用面板 |
| `web/app/src/components/file-browser/search-panel.tsx` | 新增 | 搜索面板 |
| `web/app/src/components/file-browser/use-file-browser-store.ts` | 修改 | 引用面板状态 |
| `web/app/src/components/file-browser/monaco-viewer.tsx` | 修改 | References action + 列级精度 |
| `web/app/src/components/file-browser/symbol-outline.tsx` | 修改 | 加 Find References 按钮 |
| `web/app/src/components/file-browser/index.ts` | 修改 | 导出新组件 |
| `web/app/src/app/(dashboard)/codesets/[id]/files/page.tsx` | 修改 | 集成新面板 |

## 回滚方案

- 前端：Git revert
- 后端：Git revert，已有数据中 column 属性为 0 不影响查询
