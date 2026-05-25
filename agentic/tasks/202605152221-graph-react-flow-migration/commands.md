# 命令与工具记录

## 文档信息

- Task ID: 202605152221-graph-react-flow-migration
- 日期: 2026-05-15

## 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git revert --no-edit 0119838` | revert 上次 P4（G6 节点 spec 主题感知）| ✅ cf97678 |
| 2 | `npm install @xyflow/react@^12 elkjs@^0.9 graphology@^0.25 graphology-communities-louvain@^2` | 装 4 个 React Flow + 算法依赖 | ✅ 12 packages in 14s |
| 3 | `head -120 原型/.../CustomNode.tsx` 等 | 阅读原型 7 个节点组件 + 5 个算法 utils 源码 | ✅ |
| 4 | `mkdir -p _lib/v2 _components/v2/nodes` | 建 v2 目录树 | ✅ |
| 5 | 移植 louvain.ts / containers.ts / elkLayout.ts / layerDetector.ts / types.ts / kgNodeAdapter.ts | Day 1 算法层 | ✅ |
| 6 | 移植 CustomNode.tsx / ContainerNode.tsx / LayerClusterNode.tsx | Day 1 节点组件 | ✅ |
| 7 | `./node_modules/.bin/next build` | Day 1 PoC 构建验证 | ❌ ELK 类型 `new ELK()` 报错 → 改 InstanceType 修复 |
| 8 | 重新 `next build` | 重试 | ✅ graph 路由 539 kB |
| 9 | `nohup ./node_modules/.bin/next dev -p 3010 ...` | 重启 dev server | ✅ READY 2-7s |
| 10 | `node scripts/graph-screenshot.mjs ... dark-luxury` | Day 1 PoC 截图 | ✅ 看到信息卡片 |
| 11 | 写 LayerTabs.tsx + 重构 V2GraphView 三档视图 | Day 2-3 | ✅ |
| 12 | `next build` Day 2-3 | 构建验证 | ✅ |
| 13 | `node scripts/graph-screenshot.mjs ... layer-detail` | 截 Layer detail | ⚠️ API Layer 29 节点拆 25+ container（filePath 缺失走 Louvain）|
| 14 | 修 containers.ts：fallback 用 qualified_name 派生 path | 让 groupByFolder 能工作 | ✅ 3 个 container |
| 15 | `node scripts/graph-screenshot.mjs ... expand-container` | 验展开 container | ❌ 初次失败：内部 onClick 被 RF 拦截 |
| 16 | V2GraphView 加 onNodeClick 统一分发 | 修复 container/layer/custom 点击统一走 RF | ✅ |
| 17 | 重新截图 expand-container | 验展开成功 | ✅ github 展开看 3 个 FUNCTION 卡片 |
| 18 | `GRAPH_SMOKE_QUERY=engine=g6 node scripts/...` | Day 4 验证 G6 兜底 | ✅ 无 LayerTabs + city-map 小点 |
| 19 | `node scripts/... click-custom` | Day 4 验证 V2 点节点 → Sidebar.NodeInfo | ✅ DoubleValue 显示完整 META |
| 20 | V2GraphView 加 MarkerType.ArrowClosed + neighborhood 派生 + 选中态高亮 | Day 5 | ✅ |
| 21 | `pkill next dev && rm -rf .next && nohup ... &` | 修复 next build 污染 dev cache 的 404 | ✅ |
| 22 | 截图验证 Day 5 选中态 | DoubleValue 金棕高亮 + 同 container 节点 dim | ✅ |
| 23 | V2GraphView 加 ELK 耗时 console.log + scripts 收集 console | Day 6 perf | ✅ |
| 24 | 跑 idle/layer-detail/expand-container/gin 4 个性能截图 | Day 6 measurement | ✅ ELK ≤ 200ms |
| 25 | 写 04-verification.md + 05-delivery.md + commands.md | Day 7 交付 | ✅ |
| 26 | `git push origin feat/graph-enhance` | 推送到远端 | ✅（最终步骤）|

## 关键调试事件

- **#7 ELK 类型**：`let elkInstance: ELK | null` 报"ELK is a value not a type"。改 `type ElkInstance = InstanceType<typeof ELK>` 修复
- **#13 Container 分组太碎**：API Layer 29 节点全部进 Louvain 路径（因为 file_path 缺失），稀疏边导致 Louvain 拆出 25+ 单节点 cluster。修复：containers.ts 用 qualified_name fallback path
- **#15 内部 onClick 失效**：React Flow node wrap div 拦截 click 事件。修复：用 RF 顶层 onNodeClick 统一分发，根据 node.type 路由
- **#21 next build 污染 dev cache**：build 和 dev 共用 .next 目录，build 之后 dev 拿到一堆 404。修复：rm -rf .next 后重启 dev

## 不在此次任务范围的命令

无（本次纯前端 + 文档）。
