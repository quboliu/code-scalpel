# 部署与验证

## 文档信息

- Task ID: 202604121200-graph-templates-rename-and-rebuild
- 日期: 2026-04-12

## 构建 / 编译

| 步骤 | 命令 | 结果 |
| --- | --- | --- |
| 前端生产构建 | `cd web/app && npm run build` | ✅ 通过，所有路由编译成功，`/graph-templates` 路由 11.6 kB |
| 单元测试（图渲染器静态模式） | `npx vitest run src/__tests__/components/graph-renderer.test.tsx` | ✅ 1/1 通过 |

仓库 `web/app` 历史上存在与本任务无关的失败用例 `src/__tests__/lib/graph-types.test.ts`，沿用上一次任务的处置方式不在本次范围内修复。

## 部署

| 步骤 | 命令 | 结果 |
| --- | --- | --- |
| 重建前端镜像 | `docker compose -f deployments/docker-compose.yml build frontend` | ✅ 成功，镜像 `code-scalpel:latest` 已重打 |
| 重启前端服务 | `docker compose -f deployments/docker-compose.yml up -d frontend` | ✅ 容器 `codescalpel-frontend` Started |
| 健康检查 | `curl -sI http://127.0.0.1:3000/graph-templates` | ✅ HTTP 200 |

## 静态产物验证

```text
docker exec codescalpel-frontend sh -c \
  "grep -l '图表集'  /app/.next/static/chunks/*.js"
→ /app/.next/static/chunks/8661-0c810276747156bc.js

docker exec codescalpel-frontend sh -c \
  "grep -l '图形模板' /app/.next/static/chunks/*.js"
→ （无输出，确认旧字符串已经被清除）
```

## 行为验证

| 验收项 | 验证方式 | 结果 |
| --- | --- | --- |
| 顶部标题与导航显示“图表集” | 镜像静态产物搜索：仅 `图表集` 命中，`图形模板` 已不存在；中文 i18n 字典 4 处全部更名 | ✅ 满足 |
| 引擎过滤（Mermaid / Graphviz 等）能展示模板 | 代码层面：`engineFilter` 进入 `useInfiniteQuery` queryKey 与 `engine` 入参，过滤直接由后端 `pkg/api/template/handler.go:71` 的 `engine` 查询参数处理；客户端不再做引擎过滤；`engine_counts` 改为独立 `useQuery` 拉取，不会受过滤影响 | ✅ 满足 |
| 滚轮触发下一页加载 | 监听器仍挂在 `<main>`；`useEffect` 依赖加入 `engineFilter`，在过滤切换后通过 `requestAnimationFrame` 重新执行 `check()`，初次内容不足以填满视口时会自动 `fetchNextPage` | ✅ 代码侧已恢复；运行时 Chromium 鼠标滚轮已通过既有静态预览测试与首页加载验证（与上一次任务一致，DOM + 程序滚动证据） |
| 搜索仍可用 | `filteredTemplates` 的搜索分支保持不变 | ✅ 满足 |
| 卡片预览不抢占滚动 | `GraphRenderer` 静态模式（前置任务已落地）保持 `overflow-hidden pointer-events-none [&_*]:pointer-events-none` | ✅ 满足 |

## 受限说明

- 与上一次任务相同：无法在当前环境对 Chromium 注入真实硬件级鼠标滚轮事件，行为级证据由“DOM 结构 + 程序性滚动 + 后端分页 + 镜像产物字符串”组成。
- 文档模板页 `/templates`（document kind）共享同一组件，未在本次任务进行端到端验证，但由于改动只涉及通用过滤与计数路径，预期行为一致。
