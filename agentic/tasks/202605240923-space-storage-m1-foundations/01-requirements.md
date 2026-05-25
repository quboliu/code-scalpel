# 01 - 需求分析（M1：Space 存储基础设施落地）

- Task ID：202605240923-space-storage-m1-foundations
- 日期：2026-05-24
- 任务级别：**P 级**（DB schema + 公共接口扩展 + 数据迁移）
- Parent：`tasks/202605240859-space-backend-storage-industrial-redesign/`（设计方案，用户已决断 A 满血）
- 本 M1 范围：**T1, T2/T5 增量, T3, T4, T5 端点, T6, T7, T9, T10, T11, T12**（不含 T8 Yjs，T8 在独立 M2 task）

## 一、需求背景

Parent task 已完成完整设计与用户决断（A 满血工业级）。本任务进入实施阶段，落地里程碑 1（覆盖 G1-G6 目标）。

## 二、目标

完成里程碑 1 内 11 个子工程（T1, T2/T5 增量, T3, T4, T5 端点, T6, T7, T9, T10, T11, T12），使 Space 后端达到：

- G1：单文件 ≥ 100 MB 不退化，≥ 1 GB 不报错
- G2：5k QPS GET tree+content，p99 < 50 ms
- G3：500 QPS PUT content，p99 < 200 ms
- G4：DB / object / cache 任一宕机分钟级降级，不丢数据
- G5：100w items / project，子树查询 p99 < 100 ms
- G6：多人/多端同编无丢失、无脏写

G7（实时协作）延后 M2。

## 三、非目标

- ❌ Yjs Markdown CRDT（M2 做）
- ❌ 上一轮已完成的业务层（profile-card、编辑器 UI）

## 四、影响范围

| 层 | 改动 |
|---|---|
| DB schema | 新增 1 表（space_blobs）+ 现有 items/revisions 加列 + ltree 扩展 + GIST index |
| 后端 Go 代码 | `internal/models/project_space.go` / `pkg/api/space/service.go` / `pkg/api/space/handler.go` / `internal/bootstrap/` / `cmd/server/main.go` |
| 新增包 | `pkg/cache/`（Redis client + singleflight，**派 codex**） |
| 配置 | `internal/config/config.go` 加 RedisConfig + space 相关阈值 |
| 部署 | `deployments/docker-compose.yml` 加 redis 服务（HA 升级 T10 做） |
| 前端 | 新增 presigned URL 直传适配（T5） |
| 指标 | `pkg/metrics/` 加 space_* + cache_* 系列 |

## 五、约束

- 必须保留旧 `content_text` 字段直到 M1 切流后再 cleanup（dual-write 兼容）
- 必须保留旧 `path` 字段做 ltree 双写期
- 必须可单独关掉新路径（feature flag `STORAGE_DUAL_WRITE` / `STORAGE_USE_LTREE` / `STORAGE_USE_REDIS` / project canary）

## 六、风险

| # | 风险 | 缓解 |
|---|---|---|
| R1 | ltree extension PG 版本不支持 | pg16+ 原生支持；项目用 pgvector/pgvector:pg16，已 OK |
| R2 | dual-write 期间 size > 16 KB 文件被错误写 inline | service 路由必须严守阈值 + 单测覆盖 |
| R3 | Redis 全宕击穿 DB | TTL jitter + singleflight + 限流 |
| R4 | 6 阶段迁移 backfill worker 压 DB | LIMIT 200 + FOR UPDATE SKIP LOCKED + 低峰执行 + 可暂停 |
| R5 | k6 压测无 100w 真实数据 | 写脚本灌库 + 用 fixture 跑 |

## 七、验收标准

| AC | 项 |
|---|---|
| AC1 | `go build ./...` `go test ./...` 全过 |
| AC2 | docker-compose 起 redis + 后端 + 前端，启动无 error |
| AC3 | `MigrateSpaceLtreeExtension` + 新表 + 新列 全部上线，AutoMigrate / bootstrap 无 error |
| AC4 | 上传 50 MB 文件成功（走 MinIO，不再 5 MB cap） |
| AC5 | GET /tree 命中 Redis cache（metrics 显示 hit） |
| AC6 | rename 子目录在 100w items 模拟下 p99 < 100 ms（T12 压测验证） |
| AC7 | dual-write feature flag 关闭 → 退化为旧路径全过测试 |
| AC8 | 所有变更带 task: 202605240923-space-storage-m1-foundations |
| AC9 | 用户浏览器症状级验证：能看到 space tree、能编辑保存、能上传 50 MB 不报错 |

## 八、定级理由

P 级三条满足：
- ✅ DB schema 变更
- ✅ 公共接口变更（新增 upload/init / upload/complete）
- ✅ 部署脚本变更
- ✅ 数据迁移
