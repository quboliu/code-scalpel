# Commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git status --short --branch && git log --oneline -5 --decorate` | 确认当前 feature 分支状态 | 成功；当前在 `feat/graph-cards-view`，最新提交为删除旧 Cards |
| 2 | `cat LICENSE && cat package.json` | 检查 Understand Anything 许可证和项目元信息 | 成功；MIT 许可证 |
| 3 | `rg -n "ReactFlow\|@xyflow/react\|edgeTypes\|nodeTypes..."` | 调研 UA React Flow、布局和交互源码 | 成功 |
| 4 | `sed -n ... App.tsx / GraphView.tsx / CustomNode.tsx / index.css` | 阅读 UA dashboard 布局、画布、节点和主题实现 | 成功 |
| 5 | `rg --files web/app/src/app/(dashboard)/codesets/[id]/graph` | 查看本项目 graph 前端结构 | 成功 |
| 6 | `rg -n ... map_geojson.go / MapLibreView.tsx / style.ts` | 梳理现有 GeoJSON 契约与信息面板索引 | 成功 |
| 7 | `mkdir -p agentic/tasks/202606171110-ua-cards-view-implementation` | 创建本次任务目录 | 成功 |
| 8 | `rg --files understand-anything-plugin/packages/dashboard/src` | 代码级枚举 UA dashboard 源码文件 | 成功 |
| 9 | `sed -n ... GraphView.tsx / LayerClusterNode.tsx / ProjectOverview.tsx / SearchBar.tsx / edgeAggregation.ts / layout.ts` | 代码级对照 UA 的画布、节点、搜索、信息面板、边聚合和布局实现 | 成功 |
| 10 | `npm run test -- ua-cards-model` | 验证 Cards model 转换测试 | 成功 |
| 11 | `npm run build` | 第一次构建 UI shell 改动 | 失败；`MapIterator<CardsSelection>` 不能直接 `for...of`，已改为 `Array.from(...)` |
| 12 | `npm run build` | 修复迭代器问题后重新构建 | 成功；仅有仓库既有 lint warning |
| 13 | `lsof -ti tcp:3002` / `ss -lptn 'sport = :3002'` | 检查 3002 端口占用 | 成功；发现旧 `next-server` PID `401847` 占用 |
| 14 | `kill 401847` | 停止旧 3002 服务 | 成功 |
| 15 | `cp -R .next/static .next/standalone/.next/static` 等静态资源复制命令 | 准备 standalone 部署静态资源 | 成功 |
| 16 | `setsid env PORT=3002 HOSTNAME=0.0.0.0 node .next/standalone/server.js ...` | 启动 3002 feature 预览服务 | 成功 |
| 17 | `frontend-verify withPage` 内联脚本 | 验证 onboarding、overview、layer drill-in、搜索和 console error | 成功；发现 `ContextAssembler` 搜索不到 |
| 18 | `npm run test -- ua-cards-model && npm run build` | 搜索扩展到全量 symbol 后验证 | 成功 |
| 19 | `frontend-verify withPage` 内联脚本 | 验证 `ContextAssembler` 搜索结果和导航 | 成功；发现选中 file 未居中 |
| 20 | `npm run test -- ua-cards-model && npm run build` | 增加 SelectedNodeFitView 和 z-index 修复后验证 | 成功 |
| 21 | `frontend-verify withPage` 内联脚本 | 最终浏览器症状级验证 | 成功；overview 8 nodes / 6 edges，搜索 5 results，点击后选中节点居中，console error 0 |
| 22 | `npm run test -- ua-cards-model && npm run build` | 默认中文与语言切换改动后的单测和构建验证 | 第一次成功通过类型检查但尾部进程未退出；已中断并重跑 |
| 23 | `NEXT_TELEMETRY_DISABLED=1 npm run build` | 重跑语言切换改动后的构建验证 | 成功；仅有仓库既有 lint warning |
| 24 | `setsid env PORT=3002 HOSTNAME=0.0.0.0 node .next/standalone/server.js ...` | 部署语言切换最终版本到 3002 | 成功；PID `510029` |
| 25 | `frontend-verify withPage` 内联脚本 | 验证默认中文、切换英文、刷新持久化、header 高度和 console error | 成功；中英文 header 均 70px，console error 0 |
