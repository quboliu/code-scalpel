# 命令与工具记录

## 文档信息

- Task ID: 202605131408-graph-module-enhancement
- 日期: 2026-05-13

## 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git status` / `git log --oneline -10` / `git branch -vv` | 提交前盘点工作区与分支状态 | ✅ 发现 docker-compose 改动、原型 HTML 未跟踪、feat/workbench 未 push |
| 2 | `git diff deployments/docker-compose.yml` | 查看 docker-compose 卷绑定改动 | ✅ 6 项卷从命名卷切换到 ./.data/<svc> |
| 3 | `git add .gitignore && git commit -m ...` | 提交 gitignore 更新（忽略 .data/ 和 *.bak） | ✅ commit a893702 |
| 4 | `git add deployments/docker-compose.yml example/output/go_result.json && git commit -m ...` | 提交 docker-compose 卷改动 + 删除陈旧样例（用户破例直接提交） | ✅ commit 7850d92 |
| 5 | `git add 原型设计/ && git commit -m ...` | 提交图谱前端模块设计原型 HTML | ✅ commit d54c3ac |
| 6 | `git push origin main` | 推送主分支到远端 | ✅ 三个 commit 都已 push |
| 7 | `git push -u origin feat/workbench` | 给孤立分支建立 upstream | ✅ 新建 origin/feat/workbench |
| 8 | `git fetch origin && git worktree add -b feat/graph-enhance ../feat/graph-enhance origin/main` | 从最新 main 拉出 worktree + feat/graph-enhance 分支 | ✅ HEAD d54c3ac |
| 9 | `mkdir -p docs/change/202605131408-graph-module-enhancement` | 创建任务目录 | ✅ |
| 10 | Read `原型设计/图谱前端模块设计.html`（多段） | 提取需求 | ✅ 14 章节心智模型已掌握 |
| 11 | `grep -nE '<body\|<section\|<h2...'` | 定位 HTML 章节锚点 | ✅ 14 个 section ID + 行号锁定 |
| 12 | Agent (Explore) | 调研当前图谱模块前后端实现 | ✅ 路径、API、组件、Schema 已盘点 |
| 13 | `find web/app/src -path '*codesets*graph*' -type d` | 验证图谱页目录 | ✅ 路径正确 |
| 14 | `ls web/app/src/components/kg-graph/` | 列出 kg-graph 共享组件 | ✅ GraphRenderer / useGraphState / index |
| 15 | `wc -l ...` 关键文件行数 | 评估改造规模 | ✅ page 535 / Renderer 329 / service 1540 / client 3006 |
| 16 | `grep -n 'graph: {' web/app/src/lib/api.ts` | 定位 graph API client 起点 | ✅ line 1276 |
| 17 | `grep -n showHierarchicalView ...` | 找现有 hierarchical view 实现 | ✅ useGraphState.ts:284–336 |
| 18 | `grep -n 'NODE_TYPE_STYLES' .../_lib/types.ts` | 找节点类型样式映射 | ✅ types.ts:78–93，仅 3 形状 |

> 后续实施阶段补充 build / test / verify 类命令。

## M2 + M6 切片实施命令

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 19 | `grep` G6 内置节点目录（`@antv/g6/lib/elements/nodes/`） | 确认 v5 自带 circle/rect/diamond/donut/ellipse/hexagon/triangle/star | ✅ 9 类形状全部可用 |
| 20 | `cat web/app/tsconfig.json` | 确认 `@/*` paths alias 指向 ./src/* | ✅ |
| 21 | `ln -sf ../../code-scalpel/web/app/node_modules web/app/node_modules` | worktree 复用主仓库依赖，省去 npm install | ✅ |
| 22 | `npx tsc --noEmit`（web/app） | TypeScript 类型检查 | ✅ Exit 0 |
| 23 | `npx vitest run src/__tests__/lib/graph-types.test.ts` | 类型单测 | ⚠️ 22/23（1 预存在失败 shortenLabel，不阻塞本次） |
| 24 | `npx vitest run src/__tests__/components/graph-renderer.test.tsx` | Renderer 单测 | ✅ 1/1 |
| 25 | `git stash && npx vitest ... && git stash pop` | 验证预存在失败与本次改动无关 | ✅ stash 后仍失败，确认无关 |
| 26 | `npm run lint`（next lint） | 项目 ESLint | ⚠️ 项目未配置 ESLint，暂跳过 |

## M1 三档缩放切片实施命令

| 序号 | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 27 | grep `showHierarchicalView` 调用点 | 找出 useGraphState 与 page.tsx 的耦合 | ✅ 3 处调用 |
| 28 | head GraphToolbar.tsx | 看 toolbar 的设计风格以保持一致 | ✅ |
| 29 | `npx tsc --noEmit` (1st) | 类型检查 | ❌ Button variant 'default' 无效 |
| 30 | 修 ZoomLevelSwitcher.tsx 'default' → 'primary' | 适配项目 Button.variant 枚举 | ✅ |
| 31 | `npx tsc --noEmit` (2nd) | 类型检查 | ✅ Exit 0 |
| 32 | `npx vitest run` 单测 | renderer + types | ✅ renderer 1/1；types 22/23（同预存在失败） |

## M3 导航规划切片实施命令

| 序号 | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 33 | grep `AnalysisCallPath` 类型 | 找返回结构 | ✅ `{ found, path: AnalysisEntity[], depth }` |
| 34 | head GraphContextMenu.tsx | 看现有右键菜单结构 | ✅ |
| 35 | 移除 NavigationPanel 未用 import | 清 useState / ArrowRight | ✅ tsc 通过 |
| 36 | `npx tsc --noEmit` | 类型检查 M3 | ✅ Exit 0 |
| 37 | `npx vitest run` 单测 | 回归 | ✅ 23/24（同预存） |

## M4 收藏书签切片实施命令

| 序号 | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 38 | grep `func NewService\|loadAccessibleProject` | 找鉴权方法签名 | ✅ |
| 39 | grep `RegisterRoutes` 模式 | 找路由注册位置 | ✅ |
| 40 | grep ErrorResponse 字段 | 错误响应结构 | ✅ Error/Details 与 handler 一致 |
| 41 | `go build ./...` | 后端编译 | ✅ Exit 0 |
| 42 | `npx tsc --noEmit` | 前端类型检查 | ✅ Exit 0 |
| 43 | `go test ./pkg/api/graph/... ./internal/models/...` | 后端测试 | ⚠️ no test files（项目原本就没单测） |

## M7-A 时间滑块切片实施命令

| 序号 | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 44 | grep `func.*GetSnapshotDiff\|SnapshotDiff` | 找已有 diff 实现 | ✅ neo4j/snapshot.go 早就有 |
| 45 | head analysis_handler.go | 找 resolveProject helper | ✅ |
| 46 | `go build ./...` | 后端编译 | ✅ Exit 0 |
| 47 | `npx tsc --noEmit` | 前端类型 | ✅ Exit 0 |
| 48 | `npx vitest run` | 回归 | ✅ 23/24（同预存） |

## 后端镜像部署 + 症状级初验（M4 bookmark fix）

| 序号 | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 49 | `docker build -t code-scalpel-server:latest -f deployments/docker/Dockerfile.server .` (worktree) | 构建含 M4/M7-A 的后端镜像 | ✅ 14s（缓存命中后） |
| 50 | `docker compose up -d --no-deps --force-recreate server` (main repo) | 用新镜像替换 docker server 容器，不动 postgres/neo4j | ✅ 启动健康 |
| 51 | `curl POST /graph/bookmarks` | 症状级冒烟 | ❌ ERROR: column "node_qname" does not exist (SQLSTATE 42703) |
| 52 | 根因：GORM 默认 NamingStrategy 把 `NodeQName` 字段命名为列 `node_q_name`（按驼峰断词）；service WHERE 子句用 `node_qname` 与之不匹配 | — | — |
| 53 | 修：model 加 `gorm:"column:node_qname"` tag 强制对齐 + DROP 表让 AutoMigrate 重建 | — | — |
| 54 | `docker exec postgres ... DROP TABLE IF EXISTS graph_bookmarks CASCADE` | 删旧表 | ✅ |
| 55 | rebuild + recreate server | — | ✅ |
| 56 | `\d graph_bookmarks` | 验列名 | ✅ `node_qname` 出现，`idx_graph_bookmarks_unique` 在 (user_id, project_id, node_qname) 上 |
| 57 | `curl POST/GET/DELETE /graph/bookmarks` 走通 | 症状级 | ✅ create 返回 200；list 看到条目；delete 返回 success |
| 58 | `curl GET /graph/analysis/snapshots/diff?from=fake&to=fake2` | M7-A 路由验证 | ✅ 返回 `{"error":"snapshot not found"}`（404 而非 500，证明路由 + handler 接通） |
