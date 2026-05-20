# 05 交付总结与闭环 — 本地完整重新部署

## 文档信息

- Task ID: 202605200029-full-local-redeploy
- 任务类型: 运维部署（不涉及代码/配置变更，按 CLAUDE.md 产出总结性复盘文档）
- 日期: 2026-05-20
- 基线代码: `main` @ `1163966`（templates 下线全链路收尾后的最干净状态）

## 任务目标

基于最新最干净的代码，从零完整重新本地部署整个项目，含内置图集集、内置文档集、
gin 样例项目的预载入，供用户在浏览器中完整深入测试。

## 执行内容

| 步骤 | 操作 | 结果 |
| --- | --- | --- |
| 1 | `docker compose down` | 13 容器 + 网络移除 |
| 2 | 清空 `deployments/.data/{postgres,neo4j,minio}` | 旧数据(2 项目/5 测试 run)销毁 |
| 3 | `docker compose build` | server/worker/frontend/d2-renderer 全部按最新代码重建 |
| 4 | `docker compose up -d` | 13 容器全部启动 |
| 5 | server bootstrap 自动 seed | 见下「内置数据载入」 |
| 6 | `seed-gin-codeset.sh` | gin 样例项目载入 + 代码分析 |

按用户决策：全清重部，不保留 go-etcd（旧手动上传项目）。

## 内置数据载入（bootstrap 自动）

| 数据 | 数量 | 来源 |
| --- | --- | --- |
| diagram_sets（图集） | 143 | `EnsureSystemDiagrams` + `EnsureBuiltinDiagramSetsFromTemplates` |
| diagram_set_versions | 143 | `EnsureBuiltinDiagramSetVersions` |
| documents（文档） | 20 | `MigrateMarkdownTemplatesToCollections`（embed → documents） |
| document_collections | 1 | 「我的文档」默认集 |
| card_decks（Agent 卡组） | 6 | `EnsureSystemCardDecks`（含 paper 卡） |
| users | 1 | admin demo 用户 |
| diagram_set_categories | 0 | 表存在（diagram_sets 外键依赖），无内置分类 |

## gin 样例项目

- Project ID: `d90cc154-53cc-4693-809b-94d201f26af0`
- 来源: `github.com/gin-gonic/gin` 浅克隆（zip 243KB）
- 代码分析: job `6102b481` status=**success**（100%），产出 1 份 graph_insight_snapshot

## 闭环验收

| 验收项 | 状态 |
| --- | --- |
| 13 容器全部 Up（postgres/neo4j/minio healthy） | ✅ |
| server bootstrap 无 panic、迁移完成 | ✅ |
| 内置图集 143 / 文档 20 / 卡组 6 载入 | ✅ |
| gin 样例载入 + 代码分析 success | ✅ |
| `/diagrams` `/document-collections` `/agent/card-decks` API 正常 | ✅ |
| frontend HTTP 200 | ✅ |
| paper 卡生成链路冒烟 | ✅（见 commands.md / 验证记录） |

## 浏览器测试入口

| 功能 | URL |
| --- | --- |
| 前端首页 | `http://localhost:3000` |
| 登录 | admin@codescalpel.local / Admin123456! |
| Codesets 列表 | `http://localhost:3000/codesets` |
| gin 项目 | `http://localhost:3000/codesets/d90cc154-53cc-4693-809b-94d201f26af0` |
| 图集集 | `http://localhost:3000/diagram-sets` |
| 文档集 | `http://localhost:3000/doc-collections` |
| paper 卡（生成） | `http://localhost:3000/codesets/d90cc154-53cc-4693-809b-94d201f26af0/agent/run/paper` |
| Grafana 监控 | `http://localhost:3001` |
| MinIO 控制台 | `http://localhost:9001` |

## 已知限制

- go-etcd 旧项目按用户决策已弃，未重新载入
- grafana / prometheus 历史数据未清（监控 infra，非项目数据）
- 测试新生成的 generation run / artifact 属用户测试数据
