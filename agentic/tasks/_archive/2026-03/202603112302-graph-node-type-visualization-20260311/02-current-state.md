# 現狀分析：知識圖譜節點渲染

## 後端數據模型

`pkg/graph/neo4j/client.go` 中 `Node` 結構體已包含 `Type` 字段：

```go
type Node struct {
    ID         string         `json:"id"`
    Type       string         `json:"type"`       // Package, Function, Method, Class, Struct, Interface, etc.
    Name       string         `json:"name"`
    Properties map[string]any `json:"properties,omitempty"`
}
```

後端從 Neo4j 查詢時，會解析節點標籤（除 `Entity` 外的第一個標籤）作為 `Type` 值。共 13 種：
Package, File, Class, Struct, Interface, Function, Method, Variable, Constant, Enum, TypeAlias, Field, Parameter

## 前端當前實現

文件：`web/app/src/app/(dashboard)/projects/[id]/graph/page.tsx`

### 數據流

1. API 返回 `{ nodes: [...], edges: [...] }` → 前端映射為 `KGNode[]`
2. `KGNode.type` 已保留 API 返回的 type 值（第 19 行）
3. `applyGraphData()` 中僅按 `package` 分配顏色（`PACKAGE_COLORS` 數組）
4. `renderVisibleGraph()` 中節點樣式只設置了 `fill: color`（按 package）

### G6 圖表初始化

在 `initGraph()` 中，節點配置統一為：
- `size: 32`（固定大小）
- `fill: '#4f46e5'`（統一默認色）
- 沒有按 type 區分形狀
- 通過 `style.fill` 動態覆蓋顏色（在 `renderVisibleGraph` 中按 package）

### 關鍵代碼路徑

- 第 253-293 行 `renderVisibleGraph()`：構建 G6 節點數據，設置樣式
- 第 511-568 行 `initGraph()`：G6 Graph 初始化配置
- 第 263-274 行：節點對象構造，`data.type` 已傳入但 `style` 中未使用

### 已知問題

- 節點 `type` 字段在 `data` 中傳入了但 style 層完全忽略
- 所有節點視覺上完全相同（圓形 + package 顏色）
- 詳情面板中有 `node.type` 但沒有醒目展示
- 無圖例說明

## 可能受影響的上下游

- 搜索結果列表（顯示 node.displayLabel，可增加 type 標籤）
- 節點詳情面板（右側邊欄，可增加 type 展示）
- 無後端影響
