# 01 需求分析 — seed builtin 导入验证与修复

## 文档信息

- Task ID: 202605182225-seed-builtin-verify-and-fix
- 任务级别: A 级（涉及 seed 流程，多文件影响面）
- 日期: 2026-05-18

## 需求背景

刚刚清空了项目相关的所有 docker 容器、镜像、卷、网络，目的是「从零打包」一切。
重建前需要先确认：所有种子数据（builtin）能在新一轮启动中正确导入数据库，
并且对应前端入口能正常展示与使用，不存在「数据进了表但前端看不到」或
「seed 流程半路炸了」等问题。

前期讨论已确认四张种子相关表：

| 种子来源 | 目标表 | 当前预期数量 | 前端入口 |
| --- | --- | --- | --- |
| `EnsureBuiltinDiagramSetsFromTemplates` + `EnsureSystemDiagrams` | `diagram_sets` (source_kind=builtin) | 77+38+20+2+6 ≈ 143 | `/diagram-sets` |
| `MigrateMarkdownTemplatesToCollections` | `documents`（demo admin 默认 collection） | 10 对 ≈ 20 篇 | `/doc-collections` |
| `EnsureSystemCardDecks` | `card_decks` (visibility=system) | 待查证 | `/analysis-templates` |
| `EnsureSystemTemplates`（dead code 注释中） | `templates` | 0（已注释） | `/graph-templates` |

`/graph-templates` 入口已知是空壳（templates 表无 seed），融合方案在另一任务规划；
本任务**不做融合**，只确保「现有 seed 链路在重建后没有 regression」。

## 目标

主目标：
1. 重建 docker 环境后，4 张表的 builtin 数据全部按预期入库
2. 4 个前端入口的展示行为与预期一致：
   - `/diagram-sets`：能看到 ~143 builtin
   - `/doc-collections`：能看到 ~20 篇 markdown
   - `/analysis-templates`：能看到 builtin 卡组
   - `/graph-templates`：列表为空（预期，与「dead code」注释一致）

副目标：
3. 留下完整的命令记录与验证证据，供下一次重建/CI 复用
4. 若发现 regression（任一项数量/可见性不符），用最小改动修复并落盘

## 非目标

- 不做 ① graph-templates 与 ③ diagram-sets 的融合（另起任务）
- 不改 seed 数据本身（不增不减 d2/markdown 等 fixture）
- 不改 builtin 的字段含义（如 source_kind 取值、visibility 取值）
- 不引入新的种子表

## 输入

- 现有 `internal/bootstrap/*.go` 全套 seed 函数
- 现有 `internal/bootstrap/templates/` 下的 fixture（77 d2 + 38 dot + 20 mmd + 2 puml + 10 markdown 配对）
- 现有 `deployments/docker-compose.yml`
- 现有数据库 schema（pgvector/pg16）

## 输出

- 各表实际 builtin 计数报告
- 各前端入口截图或 API 返回样本
- 若有 regression，对应代码改动与回滚说明
- 完整的 5 份交付文档 + commands.md

## 影响范围

- 不修改数据库 schema
- 不修改 docker compose 拓扑
- 可能修改 `internal/bootstrap/*.go`（仅当发现 regression）
- 不影响生产部署（本任务仅作用于本地重建后的 builtin 验证）

## 约束条件

- 必须遵循 CLAUDE.md「调试纪律」：靠证据不靠猜测，验证以「前端真能看到」为症状级证据
- 必须遵循 CLAUDE.md「文档语言规则」：所有落盘文档使用新加坡中文
- 必须保留 builtin 数据的幂等性（重启不会重复插入）
- 任何代码改动必须能在 1 个 commit 内回滚

## 风险点

1. 重建 docker 时拉取镜像或网络问题 → 提供离线 fallback 说明
2. 数据库 migration 在新环境跑挂 → 记录 migration 日志，必要时分步排查
3. 某张表 seed 函数已废弃但仍被调用 → 通过对照 `cmd/server/main.go` 调用序列发现
4. embedding 索引依赖外部 API key，无 key 时图集 reindex 可能跑挂但不应阻塞 seed
5. 前端入口 404 或 401 → 区分「seed 没进表」与「前端权限/路由问题」两类不同根因

## 验收标准

| # | 验收项 | 通过条件 |
| --- | --- | --- |
| 1 | docker compose 启动成功 | `codescalpel-server` 容器健康，日志包含 seed 完成行 |
| 2 | `diagram_sets` builtin 数量 ≥ 140 | 数据库直查或 API `GET /diagram-sets?source_kind=builtin&pageSize=200` 返回数符合 |
| 3 | `documents` builtin 文档 ≥ 20 | 数据库直查 documents 表配对数据存在 |
| 4 | `card_decks` system 卡组 ≥ 1 | 数据库直查 visibility=system 行存在 |
| 5 | `templates` 表为空（预期） | 数据库直查 0 行 |
| 6 | `/diagram-sets` 页面浏览可见 builtin 卡片 | 浏览器或 curl HTML 渲染可见 |
| 7 | `/doc-collections` 页面浏览可见 builtin 文档 | 浏览器或 curl HTML 渲染可见 |
| 8 | `/analysis-templates` 页面浏览可见 builtin 卡组 | 浏览器或 curl HTML 渲染可见 |
| 9 | `/graph-templates` 页面正常打开（列表可空） | 不报错，不 404 |
| 10 | 二次 `docker compose up` 不会重复插入 builtin | 数量保持稳定 |
