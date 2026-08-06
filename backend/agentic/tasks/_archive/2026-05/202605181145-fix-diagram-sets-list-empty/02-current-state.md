# 02 现状分析 — `/diagram-sets` 列表只显 60/147

## 文档信息

- Task ID: 202605181145-fix-diagram-sets-list-empty
- 需求标题: 修复 `/diagram-sets` 页面只显示 60 条
- 日期: 2026-05-18
- 负责人: drawing-agent

## 1. 当前实现位置

| 角色 | 文件 | 关键行 |
| --- | --- | --- |
| 页面 | `web/app/src/app/(dashboard)/diagram-sets/page.tsx` | L44 `pageSize: 60` |
| Hook | `web/app/src/app/(dashboard)/draw/hooks/useDiagramSets.ts` | L44-100 |
| 后端 handler | `pkg/api/diagramset/handler.go` | L51 默认 30、L58 透传 |
| 后端 service | `pkg/api/diagramset/service.go` | L83-88 PageSize 校验、L86-88 上限封顶 100 |
| 后端 DTO | `pkg/api/diagramset/dto.go` | L85 PageSize |

## 2. 关键代码路径与症状级证据

### 2.1 浏览器端（puppeteer 拦截）

```text
GET http://localhost:8280/api/v1/diagrams?page_size=60
status: 200
body.total: 147
body.items.length: 60
```

DOM 结果：
```text
header 「147 条」
main .grid 子元素数: 60
分页器 / 加载更多按钮: 无
```

### 2.2 后端直 curl 复核

```text
GET /api/v1/diagrams?page=1&page_size=200
total: 147
items.length: 100   ← 被 service.go L86-88 封顶到 100
```

### 2.3 前端调用链

```text
DiagramSetsPage (L39-45)
  useDiagramSets({ pageSize: 60 })       ← 默认且唯一翻页机会
    fetch /api/v1/diagrams?page_size=60
      setItems(data.items)               ← 60 条
      setTotal(data.total)               ← 147（仅用于 header 显示）
    return { items, total, ... }
  render items.map(d => <DiagramCard/>)  ← 60 张
  page footer 显示 {total} 条             ← 147
```

`total` 只用来显示数字，**和实际渲染卡数不挂钩**，也没有任何「加载下一页」的入口。

### 2.4 后端封顶

```go
// pkg/api/diagramset/service.go L83-88
if filter.PageSize < 1 {
    filter.PageSize = 30
}
if filter.PageSize > 100 {
    filter.PageSize = 100
}
```

## 3. 数据流 / 调用链

```text
PG diagram_sets (147 rows)
  ↓ SELECT ... LIMIT 60 (service.go L116-118)
HTTP /api/v1/diagrams?page_size=60 → {items:60, total:147}
  ↓
useDiagramSets → state.items (60)
  ↓
DiagramSetsPage grid → 60 cards
```

## 4. 已知问题

- 前端 `useDiagramSets` 没有 page 累积逻辑，每次都是 `setItems(data.items)`（覆盖式）
- 页面没有翻页 UI
- 后端 100 上限对于一次性列出全部 builtin 库（145+）来说偏小

## 5. 与本次需求相关的模块

- `/diagram-sets` 页面（管理视图，本任务目标）
- `useDiagramSets` hook（被两处复用：管理页 + `/draw` 内 modal）
- 后端 diagram list API

## 6. 可能受影响的上下游

| 调用方 | 影响 |
| --- | --- |
| `/diagram-sets` 管理页 | 本任务目标，正向影响 |
| `/draw` 内 `DiagramLibrary` modal | 调用同一 hook，但 modal 自己有自己的 `pageSize` 参数（实测传 60），且 modal 有分类 tab 不会一屏列全部 — 不受本次默认值改动影响 |
| `SaveAsDialog` | 不调用 list，仅 create — 无影响 |

## 7. 既有调试纪律记账

「我之前以为根因是 ___」：

- 候选 A：默认 sourceKind 过滤掉了 builtin → 否，select.value=''（全部）
- 候选 B：API 没返回数据 → 否，API 返回 total:147
- 候选 C：CORS / 鉴权 → 否，consoleErrors=0 / pageErrors=0
- **实证根因**：前端 pageSize=60 + 无翻页 UI，导致 147 条只能见 60 条；后端 100 上限同时也偏小

## 8. 结论

- 是否进入方案设计: 是
- 待澄清: 无
- 阻塞: 无
