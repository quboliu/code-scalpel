# 方案设计

## 引擎计数方案

### 候选方案对比

| 方案 | 描述 | 优点 | 缺点 |
|------|------|------|------|
| A. 后端聚合返回 | 在 ListTemplates 响应中增加 engine_counts 字段（GROUP BY engine 查询） | 一次请求即得全量数据；无额外接口 | 每次列表请求多一次聚合查询 |
| B. 独立 count 接口 | 新增 GET /templates/engine-counts 接口 | 职责分离 | 前端多一次请求，增加复杂度 |
| C. 全量加载 | page_size=9999 一次加载所有数据 | 简单 | 数据量大时响应慢，已否决过 |

**最终方案：A**。额外 GROUP BY 查询代价极小（O(engine数量) = O(4)），无需新接口，前端无需额外请求。

### 变更点

**后端：**
1. `dto.go`：`TemplateListResponse` 增加 `EngineCounts map[string]int64 json:"engine_counts,omitempty"`
2. `service.go`：增加 `GetEngineCounts(userID uuid.UUID, kind string) (map[string]int64, error)` 方法
3. `handler.go`：`ListTemplates` 中调用 `GetEngineCounts`，写入响应

**前端：**
1. `api.ts`：`templates.list` 返回类型增加 `engine_counts?: Record<string, number>`
2. `template-list.tsx`：`engineCounts` 优先使用 `data.pages[0].engine_counts`；前端计数仅作回退

## 滚动恢复方案

### 候选方案对比

| 方案 | 描述 | 优点 | 缺点 |
|------|------|------|------|
| A. 数据加载后触发 | useEffect 依赖 allTemplates.length，首次有数据时执行恢复 | 时机准确 | 需 ref 防止重复执行 |
| B. setTimeout 延迟 | 组件挂载后等待固定时间再恢复 | 简单 | 时间难以确定，可能过短或过长 |

**最终方案：A**。在 `allTemplates.length > 0` 时触发恢复，使用 `scrollRestored` ref 确保只执行一次，用 `setTimeout(fn, 100)` 等待 React 完成 DOM 渲染。

### 变更点

`template-list.tsx`：
- 新增 `scrollRestored` ref
- 修改滚动恢复 `useEffect`，依赖 `allTemplates` 而非空数组

## 兼容性影响

- 后端响应增加 `engine_counts` 为可选字段（`omitempty`），对现有客户端无破坏
- 前端计数逻辑向后兼容（当 `engine_counts` 不存在时回退到本地计算）

## 回滚方案

- 回滚前端：还原 `template-list.tsx` 中 `engineCounts` 的 useMemo 逻辑和滚动恢复 useEffect
- 回滚后端：移除 `EngineCounts` 字段和 `GetEngineCounts` 方法（无数据库变更，零风险）
