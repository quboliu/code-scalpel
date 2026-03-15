# 修改说明

## 改了什么

### 引擎筛选计数（后端+前端）

1. **`pkg/api/template/dto.go`**：`TemplateListResponse` 增加 `EngineCounts map[string]int64` 可选字段（`omitempty`）
2. **`pkg/api/template/service.go`**：新增 `GetEngineCounts` 方法，执行 `GROUP BY engine` 聚合查询，尊重与 `ListTemplates` 相同的可见性过滤逻辑
3. **`pkg/api/template/handler.go`**：`ListTemplates` 处理器在 page=1 时调用 `GetEngineCounts` 并写入响应
4. **`web/app/src/lib/api.ts`**：`templates.list` 返回类型增加 `engine_counts?: Record<string, number>`
5. **`web/app/src/components/templates/template-list.tsx`**：`engineCounts` useMemo 优先读取 `data.pages[0].engine_counts`，本地计算仅作回退

### 滚动恢复（前端）

6. **`web/app/src/components/templates/template-list.tsx`**：
   - 新增 `scrollRestored` ref，防止重复触发
   - 将滚动恢复 `useEffect` 的依赖从 `[]`（挂载时）改为 `[allTemplates]`（首次有数据时），并在数据渲染后 80ms 执行 `window.scrollTo`
   - 恢复后立即从 sessionStorage 删除保存的位置，避免后续访问错误触发

## 为什么这么改

- **引擎计数**：原因是 `useInfiniteQuery` 分页加载，第一页只有 30 条（全是 D2/PlantUML），无法从中统计出 Mermaid/Graphviz。服务端一次 GROUP BY 聚合代价极小，是最干净的解法
- **滚动恢复**：组件挂载时内容未渲染（查询数据未到），`window.scrollTo` 无效。需等数据渲染后再恢复

## 接口变更

- `GET /api/v1/templates?page=1` 响应中新增 `engine_counts` 字段（可选），向后兼容

## 是否有配置/数据变更

无

## 是否需要回滚预案

风险极低，无需专项回滚预案。若需回滚，移除后端 `EngineCounts` 字段及 `GetEngineCounts` 方法，还原前端 `engineCounts` 逻辑和滚动恢复 `useEffect` 即可。
