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

## 宿主机（VM 外）访问审计与修复

VM IP `192.168.67.3`（`enp0s1`，host-only/NAT 网络）。compose 端口均绑 `0.0.0.0`，
宿主机可达。跨机访问审计：

| 功能 | 宿主机可达 | 说明 |
| --- | --- | --- |
| 前端页面 / 全部端口 | ✅ | 端口绑 0.0.0.0 |
| 所有 API 调用 | ✅ | `resolveApiBase()` 运行时检测非 loopback 访问 host，自动改写 API host |
| CORS | ✅ | `AllowOrigins: ["*"]`、`AllowCredentials=false`、Bearer token |
| MinIO 文件上传/下载 | ⚠️→✅ | 预签名 URL 原写死 `localhost:9000`（签名含 host 不能客户端改写）。**已修复** |

**修复**：`docker-compose.yml` 的 `MINIO_PUBLIC_ENDPOINT` 改为可覆盖
`${MINIO_PUBLIC_ENDPOINT:-http://localhost:9000}`；新增 `deployments/.env`
（gitignored）设 `MINIO_PUBLIC_ENDPOINT=http://192.168.67.3:9000`。重启 server 后
预签名 URL host = `192.168.67.3:9000`，presigned PUT 往返测试 HTTP 200。

> VM IP 为 DHCP 动态地址，若重启后变化，需同步更新 `deployments/.env` 再重启 server。

## 浏览器测试入口（宿主机）

| 功能 | URL |
| --- | --- |
| 前端首页 | `http://192.168.67.3:3000` |
| 登录 | admin@codescalpel.local / Admin123456! |
| Codesets 列表 | `http://192.168.67.3:3000/codesets` |
| gin 项目 | `http://192.168.67.3:3000/codesets/d90cc154-53cc-4693-809b-94d201f26af0` |
| 图集集 | `http://192.168.67.3:3000/diagram-sets` |
| 文档集 | `http://192.168.67.3:3000/doc-collections` |
| paper 卡（生成） | gin 项目页 → Agent 卡组 → paper |
| Grafana 监控 | `http://192.168.67.3:3001` |
| MinIO 控制台 | `http://192.168.67.3:9001` |

（VM 内仍可用 `localhost` 同端口访问。）

## 已知限制

- go-etcd 旧项目按用户决策已弃，未重新载入
- grafana / prometheus 历史数据未清（监控 infra，非项目数据）
- 测试新生成的 generation run / artifact 属用户测试数据
