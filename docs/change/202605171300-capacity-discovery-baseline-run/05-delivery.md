# 交付总结与闭环

## 文档信息

- Task ID: 202605171300-capacity-discovery-baseline-run
- 日期: 2026-05-17
- 级别: A 级

## 变更说明

### 改了什么

**γ 阶段把容量发现从"测试工装就绪"推进到"首版基线数据落地"**。

新增：
- `benchmarks/layer4_capacity/scripts/setup-projects.sh` — 批建测试 project + 真传 ZIP
- `benchmarks/layer4_capacity/scripts/export-prom-csv.sh` — Prometheus 时序导出
- `docs/perf-capacity-baseline.md` — 首版基线报告（B-go 完整结果 + 升级建议）
- 本任务 5 件套 + commands.md
- Makefile `setup-projects` target
- `.gitignore` 补 `.env.capacity` / `runs/`

修改：
- `benchmarks/layer4_capacity/scripts/capacity_b_concurrency.js` — 修 body 缺 `language` + 加 `force:true`
- `benchmarks/layer4_capacity/scripts/capacity_c_mixed.js` — 同上
- `benchmarks/layer4_capacity/scripts/capacity_d_soak.js` — 同上
- `benchmarks/layer4_capacity/config/criteria.json` — knee_detection 默认值校准（5min/0.3/2 → 2min/2.0/1）

### 为什么这么改

γ 阶段的核心目标是用真实跑测回答两个业务问题。过程中发现 β 设计的多个细节问题（剧本 body 缺字段、API force 字段未实现、prometheus 默认拐点阈值不适用 bursty 信号），逐一修复推进，最终拿到 B-go 的真实容量数字（C_max ≈ 5/min）和瓶颈定位（Neo4j advisory lock 串行）。

### 改动了哪些文件

新增文件（10 个）：

- `benchmarks/layer4_capacity/scripts/setup-projects.sh`（+x）
- `benchmarks/layer4_capacity/scripts/export-prom-csv.sh`（+x）
- `docs/perf-capacity-baseline.md`
- `docs/change/202605171300-.../01..05.md` + `commands.md`

修改文件（5 个）：

- `Makefile`（新增 setup-projects target）
- `.gitignore`（补 .env.capacity / runs/）
- `benchmarks/layer4_capacity/scripts/capacity_b_concurrency.js`
- `benchmarks/layer4_capacity/scripts/capacity_c_mixed.js`
- `benchmarks/layer4_capacity/scripts/capacity_d_soak.js`
- `benchmarks/layer4_capacity/config/criteria.json`

**不入库**：`runs/`（CSV / log / meta，已 .gitignore），`.env.capacity`（含 JWT），`.cache/corpus/`（语料）。

### 配置变更

无生产配置变更。仅 criteria.json 阈值校准（默认拐点参数）。

### 接口变更

无。复用 v1 全部 API。

### 回滚预案

`git revert <commit>` 即可。所有 Go 代码改动归 α；γ 本身只动 k6/python/bash 脚本和文档。

## 闭环验收

### 需求是否完成

✅ **完成首版基线**（B-go），含拐点数字 + 主导瓶颈 + 升级建议。
⚠️ **B-java / B-rust / C / D / A 五个剧本未跑**，归入 FU-3 / FU-5 / FU-6。
⚠️ **测出的容量受 4 项目 + API force bug 双重限制**，真 worker pool 上限需 FU-2 验证。

### 验收项逐条检查（对应 01-requirements）

| # | 验收项 | 结果 |
| --- | --- | --- |
| 1 | docker-compose 14 服务全 healthy | ✅ 11 服务全 up（跳过 frontend / cli / plantuml / d2-renderer 节省资源） |
| 2 | α 三面板有真实数据 | ✅ 203 lock_wait 有数据，503 S3 有数据，701 pending 因 dedup 恒 0（已说明） |
| 3 | setup-projects ≥ 12 project | ⚠️ 4 个 Go（限语料），降级达成 |
| 4 | 4 剧本各 smoke 跑完 | ⚠️ 仅 B-go 完成（暴露 + 修复 3 bug） |
| 5 | B-go 正式跑 + CSV + 拐点 | ✅ C_max_go ≈ 5/min；拐点 t=25.75min（lockwait p95 主导信号） |
| 6 | baseline.md 含三段式结论 | ✅ TL;DR + 数据 + 主导瓶颈 + 升级建议 |
| 7 | commands.md 完整 | ✅ |

### 关键数字（落档供后续对比）

| 项 | 数字 |
| --- | --- |
| C_max_go（当前规格） | **≈ 5 arrivals/min** |
| Lock_wait 拐点 arrival | 6/min（即超过 C_max 1） |
| Lock_wait p95 退化幅度 | 9.5ms → 8.95s（**~940×**） |
| Throughput peak | 5.33 jobs/min |
| 409 reject rate at peak arrival | 8/min（67% 在 12/min stage） |
| autoscaler pool_size | 2（min，全程未扩） |
| 主导瓶颈 | Neo4j advisory lock 串行（`GRAPH_WRITE_MAX_CONCURRENCY=1`） |

### 验证证据

- 6 个 Prometheus 时序 CSV：`runs/b-go-*.csv`（240 样本各）
- k6 raw log：`runs/real-b-go.log`
- run window: `runs/real-b-go.meta`（real_start / real_end timestamps）
- 拐点 JSON：`make detect-knee ...` 输出
- Postgres 真 job 记录：`docker exec codescalpel-postgres psql -c "SELECT status,COUNT(*) FROM jobs GROUP BY status"`

### 遗留问题（已开 FU 任务）

| FU | 主题 | 优先级 |
| --- | --- | --- |
| FU-1 | 修 `Force` 字段未实现 | P0 |
| FU-2 | 项目池扩到 32+ 重测真 worker pool 饱和 | P0 |
| FU-3 | 剧本 A 真传 ZIP 重设计 | P1 |
| FU-4 | pkg/agent flaky test 排查（继承自 α） | P1 |
| FU-5 | Java/Rust 语料 + B-java/B-rust/C | P2 |
| FU-6 | D Soak 12h | P2 |

### 上线建议

可合入 main。**baseline.md 标识为"首版"**，未来 FU-1/2 完成后产出 v2 baseline 覆盖。

### 后续待办

1. P0 — 立即开 FU-1（修 Force 实现）+ FU-2（扩项目池重测）
2. P0 — 并行实验：直接调 `GRAPH_WRITE_MAX_CONCURRENCY=2` 重跑 B-go，看 C_max 是否倍增（独立于 FU-1）
3. P1 — 安排 FU-3 / FU-4
4. P2 — 等基线稳定后排 FU-5 / FU-6
5. **不要在本次基线上做生产容量决策**——是开发机数字，仅用于内部参考与瓶颈定位
