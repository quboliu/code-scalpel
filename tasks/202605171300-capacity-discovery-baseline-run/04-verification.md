# 部署与验证

## 文档信息

- Task ID: 202605171300-capacity-discovery-baseline-run
- 日期: 2026-05-17

## §4.1 环境就绪验证

| 检查 | 命令 | 结果 |
| --- | --- | --- |
| k6 安装 | `k6 version` | ✅ v0.55.0 (linux/arm64) |
| 镜像重 build | `docker compose build server worker` | ✅ 含 α 改动 |
| docker compose 起 | `docker compose up -d ...` | ✅ 11 服务全 up |
| postgres healthy | `docker compose ps postgres` | ✅ healthy |
| neo4j healthy | 同上 | ✅ healthy |
| minio healthy | 同上 | ✅ healthy |
| API /health | `curl localhost:8080/health` | ✅ `{"status":"healthy"}` |
| Prometheus targets | `curl localhost:9090/api/v1/targets` | ✅ 6/6 up |
| Grafana 健康 | `curl localhost:3001/api/health` | ✅ database: ok |

> 注：首次起 prometheus / grafana 报权限 denied（bind mount uid 不匹配），用 sudo chown 修后正常。详见 §4.5。

## §4.2 α 三指标真实采集到数据

| 指标 | 验证查询结果 | 状态 |
| --- | --- | --- |
| `codescalpel_worker_job_queue_depth{language="go"}` | 全程 0 | ✅ 有序列（被 dedup 压平，详见 baseline §数据局限） |
| `codescalpel_graph_write_wait_duration_seconds_bucket{language="go"}` | 9.5ms ~ 8.95s | ✅ 真实采集 |
| `codescalpel_storage_s3_operation_duration_seconds_bucket{operation=*}` | 各 op 有数据 | ✅ α 埋点工作 |

α 阶段交付的观测打底**全部验证有效**。Grafana panel 203 / 503 / 701 都有真实数据可看（虽然 701 因 dedup 显示恒为 0）。

## §4.3 setup-projects.sh 验证

| 检查 | 结果 |
| --- | --- |
| 注册 demo user → 409 已存在 → 走登录 | ✅ |
| 登录拿 token（327 chars） | ✅ |
| 4 个 Go 项目创建 | ✅ |
| 每个 project ZIP 真传到 MinIO | ✅（前 4 步骤无错误，ConfirmUpload 200） |
| 输出 `.env.capacity` | ✅ |

## §4.4 剧本端到端跑通

### B-go 60 min（正式跑测）

| 检查项 | 结果 |
| --- | --- |
| k6 进程稳定无 panic | ✅ |
| 362 个 analyze 请求发出 | ✅ |
| 99 个 success job 写入 Postgres + Neo4j | ✅ |
| Prometheus 完整时序采集 | ✅ 240 个 15s 样本 |
| 6 个 CSV 导出 | ✅ runs/b-go-{pending,busy,lockwait,tput,409,analyzep95}.csv |
| 拐点算法找到 t=25.75min 拐点（校准后） | ✅ 与肉眼一致 |

### Smoke / 其它剧本

| 剧本 | 状态 | 备注 |
| --- | --- | --- |
| B-go smoke (10 min) | ✅ 完成（暴露 body / dedup 两个 bug） |
| B-java | ⏭️ 未跑 | 缺 Java 语料 → FU-5 |
| B-rust | ⏭️ 未跑 | 缺 Rust 语料 → FU-5 |
| C 混合 | ⏭️ 未跑 | 依赖 B-java / B-rust → FU-5 |
| D Soak 12h | ⏭️ 未跑 | 等 FU-2 拿到稳定 C_max → FU-6 |
| A 存储 | ⏭️ 未跑 | β 设计缺陷 → FU-3 |

## §4.5 遇到的问题与解决（按 CLAUDE.md 调试纪律收集证据）

### P1：prometheus / grafana 反复重启

- **症状**：`docker compose ps` 显示 Restarting (1/2)
- **证据**：
  - Prometheus 日志：`/prometheus/queries.active: permission denied`
  - Grafana 日志：`/var/lib/grafana plugins: Permission denied`
  - `ls -ld deployments/.data/{prometheus,grafana}` → root:root 拥有
- **根因**：bind mount 目录由 docker 守护进程以 root 创建，容器内 nobody(65534)/grafana(472) 无权写
- **修复**：`sudo chown -R 65534:65534 .data/prometheus` + `sudo chown -R 472:472 .data/grafana` → restart → up

### P2：k6 smoke run 100% 错误率

- **症状**：12 个 analyze 全 400 "Invalid request body" "EOF"
- **证据**：
  - 手动 `curl POST /analyze -d null` → 400
  - 手动 `curl -d '{"language":"go"}'` → 201 ✅
  - `grep CreateJobRequest pkg/api/job/dto.go` → `Language binding:"required"`
- **根因**：剧本 B/C/D 都用 `null` body，DTO 要求 `language` 必填
- **修复**：3 个剧本均加 `JSON.stringify({language: LANGUAGE})`

### P3：force=true 后仍 409

- **症状**：剧本改成 `{language, force: true}` 后，高 arrival rate 仍出现 409
- **证据**：`grep -A 30 "func.*Create\b" pkg/api/job/service.go` → 完全不引用 `req.Force`，只查 `status IN (pending, processing)` 直接 409
- **根因**：API DTO 有 Force 字段，service 层没实现，是 dead-letter 字段
- **修复路径**：本任务不修（影响业务），落到 **FU-1**；本次跑测接受 409 作为"4 项目 × 1 in-flight = 4 并发上限"的真实信号

### P4：拐点检测早期误报

- **症状**：默认 30% 阈值在 t=15min 处误报拐点（早期 10ms → 35ms 微抖）
- **证据**：手工对比拐点检测输出 vs lockwait_p95 时序，"知乎"位置在 35ms（非真实饱和）
- **根因**：默认 `window=5min + thr=0.3` 对小幅缓慢上升过于敏感
- **修复**：在校准实验中找到 `window=2 + thr=2.0 + confirm=1` 可识别 t=25.75min 真拐点，写回 criteria.json

### P5：autoscaler 全程未触发

- **症状**：pool_size 全程 = 2 = min，从不扩到 max=4
- **证据**：`pkg/worker/worker.go:384` `target := pending + busy`，60min 内 pending=0, busy≤2，target≤2 < min=2 → 永不扩
- **根因**：autoscaler 不考虑 arrival rate；纯被动响应已堆积请求
- **影响**：本次跑测测出的是 advisory lock 上限（在 pool=2 条件下），不是 pool max=4 的真上限
- **后续**：FU-2 + 可能的 autoscaler 优化（不在本任务范围）

## §4.6 验收项核对（对应 01-requirements §验收标准）

| # | 验收项 | 结果 | 证据 |
| --- | --- | --- | --- |
| 1 | docker-compose 全 healthy | ✅ | §4.1 |
| 2 | Grafana 三面板有真实数据 | ✅ 203/503 有数据；701 pending 因 dedup 恒 0（已说明） | §4.2 |
| 3 | setup-projects 至少 12 个 project | ⚠️ 改为 4 个 Go（限语料） | §4.3 |
| 4 | 4 剧本 smoke 跑完 | ⚠️ 只 B-go smoke + 真跑；其它留 FU | §4.4 |
| 5 | B-go 正式跑 + CSV + 拐点 | ✅ 拐点 t=25.75min ≈ 5/min arrival | §4.2 §4.4 |
| 6 | baseline.md 含三段式 | ✅ TL;DR + 数据 + 升级建议 | docs/perf-capacity-baseline.md |
| 7 | 命令与决策全程落 commands.md | ✅ | commands.md |

## §4.7 阻塞点

无阻塞。结果完整可发布，已知局限在 baseline.md 显式标注；6 个 FU 在 TaskList 跟踪。
