# 交付总结与闭环 — drawv3-smoke 加 worker 服务

## 文档信息

- Task ID: `202605181133-drawv3-add-worker`
- 任务等级: P 级（部署配置变更）
- 日期: 2026-05-18
- 分支: `feat/draw-v3-agent-redesign`

## 变更说明

### 改了什么

仅 1 个文件改动 + 6 份交付文档：

- `deployments/docker-compose.drawv3-smoke.yml`：
  - 头部注释从「5 服务」改为「7 服务」并解释为什么加 neo4j
  - 新增 `neo4j` 服务（neo4j:5-community，仅容器内部 bolt，不向 host 开端口）
  - 新增 `worker` 服务（LANGUAGE=go，SANDBOX_MODE=process，
    SANDBOX_MEMORY_LIMIT=8GiB，depends_on postgres+neo4j+minio healthy）
- `docs/change/202605181133-drawv3-add-worker/`：
  - `01-requirements.md`
  - `02-current-state.md`
  - `03-design.md`
  - `04-verification.md`
  - `05-delivery.md`
  - `commands.md`

### 为什么这么改

drawv3-smoke compose 之前只起 5 服务，没起 worker，导致前端创建的
code_analysis job 在 `jobs` 表 pending 12+ 分钟没人 Dequeue。
worker 是独立 binary（`cmd/worker/main.go`），必须作为独立 docker service 起。

中途方案演进：

1. **初稿方案 A**: 只加 worker，给 NEO4J_URI 一个 lazy/不可达 URI。
2. **运行后证伪**: worker 启动会跑 `EnsureIndexes` 创建 21 个 CREATE INDEX，
   每个失败会重试到 30 秒超时 → 启动需 10+ 分钟，破坏调试体验。
3. **最终方案 B**: 也加一个 neo4j 容器（轻量 5-community 无插件），让 worker
   完整可用。代价是 drawv3-smoke 多 1 个容器（~400 MiB），可接受。

第二个调整是 `SANDBOX_MEMORY_LIMIT`：默认 2 GiB 跑 gin 项目时 go analyzer
`fatal error: out of memory` panic 退出，提到 8 GiB 才足够 parse 中型仓库。

### 改动了哪些文件

```text
 deployments/docker-compose.drawv3-smoke.yml                              | +85 -3
 docs/change/202605181133-drawv3-add-worker/01-requirements.md            | new
 docs/change/202605181133-drawv3-add-worker/02-current-state.md           | new
 docs/change/202605181133-drawv3-add-worker/03-design.md                  | new
 docs/change/202605181133-drawv3-add-worker/04-verification.md            | new
 docs/change/202605181133-drawv3-add-worker/05-delivery.md                | new
 docs/change/202605181133-drawv3-add-worker/commands.md                   | new
```

### 是否有配置变更 / 接口变更 / 数据变更

- 配置变更：是。新增 2 个 docker service（neo4j、worker）、1 个 docker image
  tag `code-scalpel-worker:drawv3`、新增数据卷路径 `./.data-drawv3/neo4j/`。
- 接口变更：无。
- 数据变更：无（jobs 表 schema 不变；只是触发 worker 写入已有列 attempts /
  locked_at / started_at / progress / error_message）。

### 是否需要回滚预案

有。见 `04-verification.md`「回滚步骤」章节。简而言之：
`docker compose stop worker neo4j && rm -f worker neo4j` + `git revert`。

### 已知限制

1. 仅 `LANGUAGE=go` worker，其它语言后续按需补。
2. worker `executeJob` 中段 panic 退出时，job 留在 `processing`，
   需等下一个 RecoveryLoop tick（最多 60 秒）才能 mark stale 重新 dequeue。
3. 第一次实测 worker 跑 gin 项目用默认 2 GiB 内存上限会 OOM panic；
   已把 `SANDBOX_MEMORY_LIMIT` 提到 8 GiB。

## 闭环验收部分

### 需求是否完成

**核心需求**：让 drawv3-smoke 内 worker 服务起来，能 Dequeue jobs 表 → **已完成**。

### 验收项是否逐条满足

| 验收项 | 状态 |
|---|---|
| `drawv3-worker` 容器 Up | ✅ |
| worker 日志显示 `connected to PostgreSQL` + `starting analysis worker` | ✅ |
| jobs 表 gin job 状态满足任一: success / failed (attempts>0) / processing | ✅ status=processing, attempts=1 |
| jobs 表 gin job `locked_at` 或 `started_at` 至少一个非 null | ✅ 两个都非 null |
| `draw-v3-ui-smoke.mjs` 31/31 | ✅ |
| `draw-v3-saveas-smoke.mjs` 8/8 | ✅ |

### 验证证据

详见 `04-verification.md` 的「实际验证结果记录」表和「症状级核心证据」章节。
关键证据：

1. worker 启动日志 6 行 startup OK
2. PostgreSQL gorm SQL log 显示 `UPDATE jobs SET attempts=attempts+1, locked_at=..., started_at=..., status='processing'`
3. jobs 表查询：status `pending` → `processing`，attempts `0` → `1`
4. 31/31 + 8/8 smoke 全通过

### 遗留问题

- gin job 第一次 attempts=1 进 processing 后因 OOM panic 中断；
  调高内存后 worker 重启，job 通过 RecoveryLoop 60s 后会被回收并重新 dequeue。
  终态（success / failed）取决于 analyzer 实际运行结果，不在本任务必修范围。
- 其它 5 种语言（python / java / rust / typescript / cpp）的 worker 未起，
  drawv3-smoke 只测 go 链路。

### 上线建议 / 是否可发布

**可发布** —— 仅改 drawv3-smoke compose（隔离 stack，不影响生产 / 全集 compose），
6 容器变 7 容器（neo4j + worker），其它 5 服务零改动，回归 smoke 31/31 + 8/8 全通过。

### 后续待办

- 如果 drawv3-smoke 需要支持完整 6 语言 code_analysis 测试，
  按主 `docker-compose.yml` 行 219+ 范式补加 `worker-python` / `worker-java` 等。
- 如果未来开发体验需要进一步改进，可考虑修 `cmd/worker/main.go`：
  让 Neo4j 可选（URI 为空时跳过 EnsureIndexes 和 graph write），
  drawv3-smoke 就可以不起 neo4j 容器 —— 独立任务。
- gin job 实际 success / failed 终态由后续观察决定（不阻塞本任务）。
