# 方案设计

## 文档信息

- Task ID: 202604121200-graph-templates-rename-and-rebuild
- 日期: 2026-04-12

## 候选方案对比

### 方案 A：纯客户端预取所有页

- 做法：当用户切换过滤时，把所有页全部 `fetchNextPage` 拉完，然后在客户端过滤。
- 优点：改动小，沿用现有逻辑。
- 缺点：首次切换过滤时可能拉数百条数据，体验差；服务端已经支持 `engine` 过滤，浪费能力。

### 方案 B：把过滤下推到服务端（采用）

- 做法：把 `engineFilter` 计入 `useInfiniteQuery` 的 queryKey，并作为 `engine` 参数发到服务端；后端按引擎过滤后返回，分页继续生效。
- 优点：吻合后端能力，过滤后只拉当前引擎的数据，第一页就有数据，无限滚动天然恢复；从根本上修掉“还没有模板”与“滚轮无法浏览”的耦合问题。
- 缺点：`engine_counts` 必须保留“总览不受过滤影响”的语义，需要在切换过滤时不刷掉它。

### 方案 C：完全重写 TemplateList

- 优点：可以一次性梳理代码风格。
- 缺点：用户已明确“能修就修，否则再重构”，且 A 级任务不应扩大改动面，留下回归隐患。

## 最终方案

采用方案 B，在 `TemplateList` 内部做最小幅度的重构：

1. 把 `engineFilter` 计入 `useInfiniteQuery` 的 queryKey 与 `queryFn` 入参，过滤改为服务端执行。
2. 用一个独立、只取 1 条记录的 `useQuery` 拉取“总览 `engine_counts`”，仅依赖 `kind`，过滤切换时不会被失效，从而保证按钮上的角标稳定。
3. 客户端只保留 `search` 关键字过滤（仍只在已加载页内生效，行为与现状一致，但不会再因为过滤导致空列表）。
4. 滚动监听重写为：在 `requestAnimationFrame` 内首次定位 `<main>`；监听依赖加入 `engineFilter`，过滤切换后重新执行 `check()`，以处理“切换过滤后内容尚未填满视口”的初始加载。
5. 重命名：`web/app/src/lib/i18n.tsx` 的 4 处“图形模板”全部替换为“图表集”，英文 `Graph Templates` 对应改为 `Diagram Sets`。
6. 卡片预览不动；`GraphRenderer` 静态模式保持现状，已经被 `[&_*]:pointer-events-none` 完全屏蔽指针事件，再叠加 `overflow-hidden`，不会再抢占滚动。

## 变更点清单

- `web/app/src/lib/i18n.tsx`
  - line 35: `'Graph Templates'` → `'Diagram Sets'`
  - line 813: `'图形模板'` → `'图表集'`
  - line 1102: `'...Markdown 与图形模板...'` → `'...Markdown 与图表集...'`
  - line 1106: `'...文档或图形模板...'` → `'...文档或图表集...'`
  - line 1114: `'图形模板'` → `'图表集'`
- `web/app/src/components/templates/template-list.tsx`
  - 增加独立 `useQuery` 拉取“总览 engine 计数”。
  - `useInfiniteQuery` 的 queryKey 增加 `engineFilter`，`queryFn` 透传 `engine`。
  - 删除客户端引擎过滤分支，只保留搜索分支。
  - 滚动监听依赖加入 `engineFilter`，并在 `requestAnimationFrame` 中首次定位主容器。
  - `engineCounts` 改为读取独立的总览查询结果，作为按钮角标的稳定来源。

## 接口 / 数据结构 / 配置变更

- 接口：无（已经存在 `engine` query 参数与 `engine_counts`）。
- 数据结构：无。
- 配置：无。

## 兼容性影响

- 文档模板页 `/templates` 共享同一组件，将自动获得相同行为；`engine_counts` 总览查询逻辑同样适用。
- i18n 的 `templates.stats.diagram`、`templates.subtitle` 等字符串，在文档模板页也会显示为“图表集”，与本次产品决定一致。

## 回滚方案

- 通过 `git revert` 回退本次提交即可恢复。
- i18n 改动可以独立回退，列表组件改动可以独立回退。

## 验证方案

1. `npm run build`（在 `web/app/` 内执行）。
2. `npx vitest run src/__tests__/components/graph-renderer.test.tsx` 保证既有静态预览测试通过。
3. 本地 Docker `frontend` 重建：`docker compose -f deployments/docker-compose.yml build frontend && docker compose -f deployments/docker-compose.yml up -d frontend`。
4. 手动验证：
   - 顶部标题、导航显示“图表集”。
   - `/graph-templates` 首页能加载、滚轮可触发第 2 页。
   - 点击 `Mermaid` / `Graphviz` 等过滤，列表显示对应引擎模板，且可以继续滚动加载更多。
   - 取消过滤回到全部视图，搜索可用。
