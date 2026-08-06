# 04 验证：Profile Card 合一 + 概览页产物状态

## 构建/单测
go build ./... 与 pkg/artifact、pkg/api/artifact、pkg/api/space、internal/bootstrap 全绿（worktree 与合并后 main 各跑一次）。前端 npm run build 通过。

## live 症状级验证（主栈 :8080/:3000，dogfood 项目）
- 迁移：jobs 7 行 readme→profile；artifact_runs track 分布 enrich/profile/lexicon/diagram 各 7，readme 归零。
- 修复 1（验证中发现）：analysis_runs 表从未建过（AutoMigrate 漏注册），状态接口 42P01 → 补注册后部署，接口 200。单测假绿原因：SQLite AutoMigrate 自建表。
- 状态聚合：四格 knowledge_graph(generating，布局落后判定正确)/profile/lexicon/diagram(success)。
- 手动重跑 API：POST /artifacts/tracks/profile/rerun 一次成功，run 复位重生成 succeeded；meta 含 evidence(80 包/耦合/热点/调用统计)、harness.mode、project-profile.md——新证据管线 live 实证。
- 概览页截图：产物状态四格 + 每格重跑按钮 + Profile 画像渲染（大纲/Regenerate），console 0。
- 术语册页旧状态条已移除，术语册功能保留。

## 验证中登记的新打磨项
1. scripts 配方 rerun_artifact_track 裸 INSERT 撞 uq_artifact_runs_identity，应统一 orchestrator 复位语义（15:48 hook 链实证）。
2. hook 执行与项目解耦（asset.published 无 project_id 永远不触发 hook；jobs.project_id NOT NULL 钉死）。
3. 术语册符号注解写 Neo4j 顶高 graph_version，逼布局白重算，语义需重审。
4. documents/diagrams 等旧发布路径不走 PublishPointer、不发 asset.published 事件。
