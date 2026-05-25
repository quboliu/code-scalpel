# 现状分析

## 引擎筛选计数问题

### 当前实现位置
`web/app/src/components/templates/template-list.tsx`，`engineCounts` useMemo 块（约第 75-81 行）

### 关键代码路径
```typescript
const engineCounts = useMemo(() => {
    const counts: Record<string, number> = { all: allTemplates.length }
    for (const eng of ALL_ENGINES) {
        counts[eng] = allTemplates.filter((t) => t.engine === eng).length
    }
    return counts
}, [allTemplates])
```
`allTemplates` 来源于 `useInfiniteQuery` 已加载的页面数据，初始只有第一页 30 条。

### 数据流
1. 组件挂载 → `useInfiniteQuery` 发起第一页请求（page=1, page_size=30）
2. 后端按 `updated_at DESC` 排序，返回最近更新的 30 条（全是 D2/PlantUML）
3. 前端从 30 条中统计引擎，只得到 D2(28) 和 PlantUML(2)
4. Mermaid(20) 和 Graphviz(38) 因不在已加载数据中，计数为 0，标签不显示

### 后端返回结构
`TemplateListResponse`（`pkg/api/template/dto.go`）：
```go
type TemplateListResponse struct {
    Templates []TemplateResponse `json:"templates"`
    Total     int64              `json:"total"`
    Page      int                `json:"page"`
    PageSize  int                `json:"page_size"`
}
```
不含引擎分组计数。

## 滚动恢复问题

### 当前实现位置
`web/app/src/components/templates/template-list.tsx`，第 101-116 行

### 关键代码
```typescript
useEffect(() => {
    const saved = sessionStorage.getItem(SCROLL_KEY)
    if (saved) {
        const y = parseInt(saved, 10)
        requestAnimationFrame(() => {
            window.scrollTo(0, y)
        })
    }
}, [])
```

### 问题根因
`useEffect` 在组件挂载时（依赖数组为 `[]`）运行，此时 `useInfiniteQuery` 尚未返回数据，页面内容高度为 0（仅显示骨架屏），`window.scrollTo()` 无效果。`requestAnimationFrame` 在下一帧执行，仍在数据加载完成之前。

## 与本次需求相关的模块

- `pkg/api/template/service.go`：`ListTemplates` 方法，需增加聚合查询
- `pkg/api/template/dto.go`：响应结构体，需增加 `EngineCounts` 字段
- `pkg/api/template/handler.go`：`ListTemplates` 处理器，需调用聚合查询并写入响应
- `web/app/src/lib/api.ts`：`templates.list` 的返回类型，需增加 `engine_counts`
- `web/app/src/components/templates/template-list.tsx`：引擎计数逻辑与滚动恢复逻辑
