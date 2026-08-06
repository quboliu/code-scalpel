# 命令与工具记录

## 文档信息

- Task ID: 202604121200-graph-templates-rename-and-rebuild
- 日期: 2026-04-12

## 命令记录

| 序号 | 命令 / 工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | `ls /home/quboliu/WorkSpace/code-scalpel/` | 总览仓库根 | ✅ |
| 2 | Explore agent (graph-templates 模块) | 定位前端、后端、i18n、滚动 / 过滤路径 | ✅ 报告完整 |
| 3 | `Read template-list.tsx` | 阅读完整组件实现 | ✅ |
| 4 | `Read graph-renderer/index.tsx (60-115)` | 确认静态预览模式实现 | ✅ |
| 5 | `Read api.ts (1505-1554)` | 确认 `templates.list` 已支持 `engine` 参数 | ✅ |
| 6 | `Read handler.go (60-112)` | 确认后端已支持 `engine` 过滤 + `engine_counts` | ✅ |
| 7 | `Grep '图形模板\|graphTemplates' i18n.tsx` | 列出待重命名位置 | ✅ 共 5 处 |
| 8 | `Read immersive-mode.tsx (50-78)` | 确认 `<main>` 是滚动容器 | ✅ |
| 9 | `Edit i18n.tsx`（5 次）| 重命名 | ✅ |
| 10 | `Edit template-list.tsx`（3 段）| 引擎过滤下推 + 总览查询 + 滚动监听依赖 | ✅ |
| 11 | `cd web/app && npm run build` | 前端生产构建 | ✅ 通过 |
| 12 | `npx vitest run src/__tests__/components/graph-renderer.test.tsx` | 静态预览单测 | ✅ 1/1 通过 |
| 13 | `docker compose -f deployments/docker-compose.yml build frontend` | 重建前端镜像 | ✅ |
| 14 | `docker compose -f deployments/docker-compose.yml up -d frontend` | 重启容器 | ✅ Started |
| 15 | `curl -sI http://127.0.0.1:3000/graph-templates` | 健康检查 | ✅ 200 OK |
| 16 | `docker exec ... grep -l '图表集\|图形模板' /app/.next/static/chunks/*.js` | 验证镜像静态产物已包含新字符串、不含旧字符串 | ✅ |
