# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git status --short --branch` | 确认当前 Cards 分支状态 | 成功，分支 `feat/graph-cards-view`，起始时工作区干净 |
| 2 | `git clone --depth=1 https://github.com/Egonex-AI/Understand-Anything.git /tmp/understand-anything-src` | 拉取 Understand Anything 源码 | 成功 |
| 3 | `rg --files` | 扫描 Understand Anything 仓库结构 | 成功，定位 dashboard 包 |
| 4 | `sed -n ... package.json` | 查看 UA 根包和 dashboard 依赖 | 成功，确认 `@xyflow/react`、`elkjs`、`d3-force` |
| 5 | `rg -n "ReactFlow|edge|Bezier|..."` | 搜索 edge renderer、layout、React Flow 用法 | 成功 |
| 6 | `sed -n ... GraphView.tsx` | 阅读代码图 overview/detail edge 生成逻辑 | 成功 |
| 7 | `sed -n ... KnowledgeGraphView.tsx` | 阅读 knowledge graph edge 生成逻辑 | 成功 |
| 8 | `sed -n ... edgeAggregation.ts` | 阅读 layer/container edge 聚合逻辑 | 成功 |
| 9 | `sed -n ... layout.ts` / `sed -n ... elk-layout.ts` | 阅读 UA 布局和 ELK 配置 | 成功 |
| 10 | `sed -n ... index.css` | 阅读 UA edge/theme 相关 CSS | 成功 |
| 11 | `rg -n ... web/app/node_modules/@xyflow...` | 在本机已安装 React Flow 包中确认内置 edge 类型 | 成功，确认默认 edge 为 BezierEdge |
| 12 | `sed -n ... CardsMapLibreView.tsx` / `sed -n ... cardsMapLibre.ts` | 对照当前 Cards MapLibre 实现 | 成功 |
| 13 | `mkdir -p agentic/tasks/202606171029-ua-edge-source-study` | 创建分析任务目录 | 成功 |
| 14 | `apply_patch` | 落盘源码级调研交付文档和命令记录 | 成功 |
| 15 | `git diff --check` / `git status --short --branch` | 提交前检查文档改动和工作区 | 成功 |
| 16 | `git add ...` / `git commit -m ...` / `git push` | 提交并推送源码级调研记录 | 成功 |
