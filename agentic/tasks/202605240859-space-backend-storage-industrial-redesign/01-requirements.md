# 01 - 需求分析（Space 后端存储工业级重设计）

- Task ID：202605240859-space-backend-storage-industrial-redesign
- 日期：2026-05-24
- 任务级别：**P 级**（涉及数据库结构变更 + 公共接口语义变更 + 文件存储后端引入）
- 上游约束：仅做设计与方案决断，不进入实施（实施另开 task）

## 一、需求背景

用户原话：

> 重新设计 space 的后端存储：http://192.168.67.3:3000/codesets/d90cc154-53cc-4693-809b-94d201f26af0/space ，你和 codex 和 agy 一起商量出来一个最合适的，工业级的方案，要高性能，高可用，高并发都能扛。

诊断（结合现状摸排，详见 `02-current-state.md`）：

- 上一轮 task `202605221327-space-module-redesign` 完成了 **业务层 + UI**（7 类编辑器、profile-card 一等公民、CRUD/Rename/Tree、乐观锁/级联/部分唯一索引）
- 但 **存储基础设施层** 仍是 "demo 级"：
  - 文件内容全压在 `project_space_revisions.content_text` TEXT 字段，inline ≤1MB，upload ≤5MB
  - `storage_backend = "object"` 是预留字段但 **未落地实现**，没有 S3 / MinIO / 本地对象池
  - 无分布式缓存（树查询、内容读取每次穿 DB）
  - 无实时协作（多人同编 last-write-wins + 409）
  - 邻接表 + LIKE 通配符做子树查询，深目录性能未知
  - 单进程后端，无水平扩展验证、无副本读写分离
- 工业级标准：高性能（树/读/写延迟可承诺）、高可用（副本/故障切换）、高并发（万级并发写、十万级并发读）三者都要扛

## 二、目标 / 非目标

### 目标

| # | 目标 | 量化指标（最终方案中校准） |
|---|---|---|
| G1 | 大文件支持 | 单文件 ≥ 100 MB 不退化，≥ 1 GB 不报错 |
| G2 | 高读 QPS | 单实例 ≥ 5k QPS `GET /tree` + `GET /content`，p99 < 50 ms |
| G3 | 高写并发 | 单实例 ≥ 500 QPS `PUT /content`，p99 < 200 ms |
| G4 | 高可用 | DB / 对象存储 / 缓存任一节点宕机不影响读写（最多分钟级降级） |
| G5 | 树结构高性能 | 100 万 items / project，子树查询 p99 < 100 ms |
| G6 | 并发安全 | 多人/多端同编不产生数据丢失或脏写，冲突给清晰诊断 |
| G7 | 协作能力 | 至少支持「多人查看实时同步」「单文件多人光标可见」「Markdown 可 CRDT 合并」其一 |
| G8 | 可观测 | 慢查询、热点 key、存储吃满都能在 dashboard 看到 |
| G9 | 演进路径 | 现网数据可平滑迁移，可回滚 |

### 非目标（本轮明确不做）

- ❌ 不做编辑器 UI 改版（上一轮已完成）
- ❌ 不做 profile-card AI 生成 pipeline 改版
- ❌ 不引入私有 SaaS 依赖（必须可在自托管 + Docker Compose 下跑通）
- ❌ 不做计费 / 配额 / quota（另开 task）
- ❌ 不重写 draw 模块（draw 是独立模块，space 仅引用 file_kind）

## 三、输入 / 输出

### 输入

- 上一轮设计：`tasks/202605221327-space-module-redesign/03-design.md`
- 现状代码：`internal/models/project_space.go` / `pkg/api/space/handler.go` + `service.go` / `web/app/src/app/(dashboard)/codesets/[id]/space/`
- 现状评审：上一轮 codex 10 条评审、5 条已修
- 三方独立设计：claude / codex gpt-5.5 / agy

### 输出

本任务交付物：

1. `01-requirements.md`（本文件）
2. `02-current-state.md`（现状盘点 + 痛点表）
3. `03-design.md`（合并三方输入后的最终方案 + 候选）
4. `04-verification.md`（设计阶段自检 + 三方一致性证据）
5. `05-delivery.md`（设计阶段闭环 + 后续实施 task 建议）
6. `commands.md`（命令记录）
7. `_claude-design.md` / `_codex55-design-raw.md` / `_agy-design-raw.md`（三方独立产物）

**本任务不交付代码改动**。实施开新 task。

## 四、影响范围

| 层 | 影响 |
|---|---|
| DB schema | `project_space_*` 4 张表都可能演进（字段增 / 索引调 / 拆表） |
| 文件存储 | 新增 object storage 依赖（MinIO / S3-compatible） |
| 缓存 | 可能新增 Redis 依赖（或复用现有） |
| API 契约 | `/api/projects/:id/space/*` 可能增加新端点（如 presigned URL / WS upgrade），现有端点语义不破坏 |
| 部署 | docker-compose.yaml 必须随之扩 |
| 前端 | 大文件上传/下载需切 presigned URL；编辑器接 WS / SSE（若选 CRDT 方案） |
| 监控 | 新增指标 / 日志埋点 |

## 五、约束

- **自托管为先**：方案必须可在 docker-compose 启动，不强依赖云厂商 SaaS
- **PostgreSQL 为主 DB**：现网已用，迁移成本高，不轻易换
- **Go 后端**：现有 `pkg/api/space` 是 Gin + GORM
- **凭证安全**：访问 object storage 的凭证必须走 env / secret，不落代码
- **零数据丢失**：迁移期间 inline → object 必须 dual-write 或 dry-run 验证
- **可回滚**：每个变更必须有回滚步骤

## 六、风险点

| # | 风险 | 严重度 | 缓解 |
|---|---|---|---|
| R1 | inline → object 迁移期间内容丢失 | 高 | dual-write + checksum 校验 + 灰度按 project 切 |
| R2 | 引入 Redis/MinIO 增加运维复杂度 | 中 | 全部用 docker-compose 默认起；提供「单机模式」开关回退到 inline-only |
| R3 | 树查询从邻接表迁到物化路径，递归更新代价大 | 中 | 用 ltree 或 path 字符串前缀索引；rename 走批量 UPDATE |
| R4 | CRDT 引入后状态机巨复杂，可能引出更大的 bug | 高 | 先做轻量版（光标/在线状态广播），CRDT 合并放第二阶段 |
| R5 | 高并发压测前不知道瓶颈 | 中 | 设计阶段就列出 benchmark 计划，实施 task 必做 |
| R6 | 三方方案分歧大用户难抉择 | 中 | 03-design.md 必须收敛到 ≤4 个候选，给出明确取舍 |

## 七、验收标准（设计阶段）

| AC | 项 |
|---|---|
| AC1 | 现状盘点必须覆盖：4 张表 schema / 10 个 API / inline 阈值 / object 未实现 / 邻接表 / 无 CRDT / 5 条 codex 阻塞项 |
| AC2 | claude / codex gpt-5.5 / agy 三方各自出独立设计，且互不参考 |
| AC3 | 最终 03-design.md 必须明确：数据模型 / 内容存储 / 并发控制 / 实时协作 / 缓存 / 高可用 / 迁移路径 / 回滚方案 八个维度 |
| AC4 | 必须给出 ≥2 个候选方案 + 推荐理由 + 取舍 |
| AC5 | 必须有用户决断结果（AskUserQuestion） |
| AC6 | 闭环文档 `05-delivery.md` 必须列出后续实施 task 拆分建议 |

## 八、定级理由

P 级触发条件：

- ✅ 数据库结构变更（4 张表都可能演进）
- ✅ 公共接口变更（API 契约扩展）
- ✅ 部署脚本变更（新增 MinIO/Redis）
- ✅ 数据迁移（inline → object 现网数据搬迁）

P 级要求的「灰度方案 / 监控观察点 / 回滚方案」必须在 03-design.md 中体现。
