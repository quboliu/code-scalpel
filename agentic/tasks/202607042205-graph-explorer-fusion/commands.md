# commands.md — 202607042205-graph-explorer-fusion

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | Explore subagent（very thorough）扫 graph 三视图现状 | 现状分析素材（见 02） | 成功 |
| 2 | `git checkout -b feat/graph-explorer-fusion` | 建任务分支（v1 前端仓，main 起点） | 成功 |
| 3 | S1 实施：api.ts 六件套类型+方法；explorer/{lib/g6Config,lib/explorerStore,components/ExplorerCanvas,ExplorerView}；page.tsx 默认视图切到 ExplorerView | 骨架+社区总览冷启动+种子上图+双击拓展+Inspector | 完成 |
| 4 | `npx tsc --noEmit` | 类型检查 | 首轮 4 个自有错误（CatalogEntity.type 不存在 / G6 事件签名）已修；余 11 个错误头全在 src/__tests__（改动前基线一致，既有债） |
| 5 | `npm run test` | vitest 全量 | 105 文件 / 522 测试全过 |
| 6 | `docker compose build frontend && up -d frontend` | 部署 :3000 验证 S1 | （见下轮记录） |
