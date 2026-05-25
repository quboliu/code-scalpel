# 方案设计：容量上限发现剧本与判定矩阵

## 文档信息

- Task ID: 202605171045-capacity-discovery-design
- 日期: 2026-05-17

## §3.1 总体方案

新增 **Layer 4 - Capacity Discovery** 层，承接 v1 已建的 Layer 1-3 + Profiling + CI + 可观测性。

```text
┌───────────────────────────────────────────────────────┐
│ v1 已建（复用）                                          │
│   Layer 1: 单元 benchmark                              │
│   Layer 2: k6 负载脚本（SLO 验证）                       │
│   Layer 3: 集成 benchmark                              │
│   Profiling / CI 回归 / Grafana                        │
└───────────────────────────────────────────────────────┘
                          ↓ 承接
┌───────────────────────────────────────────────────────┐
│ Layer 4 - Capacity Discovery（本任务设计）              │
│                                                       │
│ 剧本 A: 存储容量上限                                     │
│ 剧本 B: 单语言 KG 分析并发上限                            │
│ 剧本 C: 多语言混合并发上限                               │
│ 剧本 D: 长时稳定性（Soak）                              │
│                                                       │
│ ├── 4 准则判定矩阵                                       │
│ ├── 5 档真实语料库                                       │
│ ├── 3 个补充 Grafana 面板                                │
│ └── 容量基线报告模板                                     │
└───────────────────────────────────────────────────────┘
```

---

## §3.2 四个剧本

每个剧本的"主导准则"决定何时停止；"辅助准则"用于解释瓶颈。

### 剧本 A：存储容量上限

> 回答：**最大能容纳多少个上传项目？**

| 项 | 内容 |
| --- | --- |
| 自变量 | 累计上传项目数 N |
| ramp-up 曲线 | 每分钟新增 K 个项目（K 从 1 起，每 10 分钟翻倍），用循环上传梯度语料 |
| 主导准则 | 资源饱和（MinIO 磁盘使用率 ≥ 85%） |
| 辅助准则 | 列表 API P95 > 5s；元数据查询 P95 > 1s |
| 停止条件 | 任一准则触发 OR 磁盘剩余 < 10GB（安全边界） |
| 需采集指标 | MinIO 磁盘使用率（node_exporter / mc admin）、`POST /upload-complete` P95、`GET /projects` P95、PostgreSQL `projects` 表行数与索引大小 |
| 产出 | 在本机当前磁盘容量下，最大项目数 N_max；其中元数据/对象存储/查询哪一项先饱和 |

实施侧关键设计：
- 上传内容**复用同一个 ZIP**（避免占满磁盘前先把语料下载磁盘塞满），通过 MinIO 多份对象写入模拟
- 每完成一批，调用 `GET /projects?page=1&size=100` 测列表性能退化

### 剧本 B：单语言 KG 分析并发上限

> 回答：**单语言情况下，最大能支持多少个并发的 KG 分析任务？**

| 项 | 内容 |
| --- | --- |
| 自变量 | 同语言并发触发分析的项目数 C |
| ramp-up 曲线 | C 从 1 起，每 5 分钟 +1（持续到拐点） |
| 主导准则 | Worker 队列堆积（`pending_jobs` 持续 > C × 2 且 5 分钟内不下降） |
| 辅助准则 | Advisory Lock 等待时间均值 > 30s；`POST /analyze` P95 > 5s；Worker 内存 > 沙箱限额 80% |
| 停止条件 | 任一准则触发 |
| 需采集指标 | `pending_jobs` 队列长度（Postgres 查询）、`codescalpel_worker_pool_busy{language}`、`codescalpel_analysis_stage_duration_seconds{stage}`、**新增** `codescalpel_advisory_lock_wait_seconds{language}` |
| 产出 | Go / Java / Rust 各自的最大并发 C_max；瓶颈定位（worker 池满 / lock 串行 / Neo4j 写慢） |

实施侧关键设计：
- 每个语言单独跑一轮（隔离 worker pool 互不影响）
- 每个项目都用同一份语料，去除"项目大小差异"变量
- Advisory Lock 是当前架构里最强串行点，剧本 B 的核心目标就是量化这个锁带来的实际并发上限

### 剧本 C：多语言混合并发上限

> 回答：**全语言同时分析时，最大综合并发？**

| 项 | 内容 |
| --- | --- |
| 自变量 | Go / Java / Rust 三个语言各自并发数 (C_go, C_java, C_rust) |
| ramp-up 曲线 | 按 v1 已建 `mixed_workload.js` 的语言权重（4:2:2）等比例 ramp-up |
| 主导准则 | 任一语言队列堆积（同 B） |
| 辅助准则 | Neo4j 整体写入吞吐降至单语言峰值的 60% 以下；MinIO 读 P95 > 1s |
| 停止条件 | 主导准则触发 OR 任一辅助连续 2 分钟超阈 |
| 需采集指标 | 同 B + Neo4j 节点写入速率（`codescalpel_analysis_stage_duration_seconds{stage="neo4j_write"}` 反推） |
| 产出 | 混合场景下三语言可同时支持的并发组合；定位是否 Neo4j 单实例为共享瓶颈 |

实施侧关键设计：
- Advisory Lock 是**语言粒度**——剧本 C 验证 3 个锁同时存在时 Neo4j 是否成为新的共享瓶颈
- 对比 (C_go=X, C_java=Y, C_rust=Z) 各自单独跑 B 的 C_max，看混合时各自能拿到 C_max 的多少比例

### 剧本 D：长时稳定性（Soak）

> 回答：**持续 12-24h 中等负载下，系统是否有内存泄漏 / 连接泄漏 / 累积性退化？**

| 项 | 内容 |
| --- | --- |
| 自变量 | 时间 T（12h、24h） |
| 加载剧本 | 取剧本 B 拐点的 70%（稳态负载，非压力），持续运行 |
| 主导准则 | 进程 RSS 持续上涨（线性趋势 > 5%/h） OR 任一服务自动重启 |
| 辅助准则 | Postgres 连接数上涨 / Neo4j 句柄数上涨 / MinIO 磁盘累计增量超出预期 / P95 累积漂移 > 2× 初值 |
| 停止条件 | 主导准则触发 OR T 到达 |
| 需采集指标 | 进程 RSS（node_exporter）、Postgres `pg_stat_activity`、Neo4j JMX 或 `:metrics` 端点、所有 v1 已有指标的长时趋势 |
| 产出 | 稳定性结论（稳 / 缓慢退化 / 不稳）；若退化，主要内存/资源泄漏位置 |

---

## §3.3 多准则判定矩阵

| 准则 | 剧本 A 存储 | 剧本 B 单语言并发 | 剧本 C 混合并发 | 剧本 D Soak |
| --- | --- | --- | --- | --- |
| 错误率 ↑（5xx > 1%） | 辅助 | 辅助 | 辅助 | 辅助 |
| P95 延迟超阈 | 辅助（列表/元数据 API） | 辅助（analyze API） | 辅助 | 辅助（长时漂移） |
| Worker 队列堆积 | — | **主导** | **主导** | 辅助 |
| 资源饱和 | **主导**（磁盘） | 辅助（lock/mem） | 辅助（Neo4j 吞吐） | **主导**（RSS） |

读法：剧本 B 触发"任一辅助"未必停，但**主导准则触发即停**；多准则同时触发时，按主导记录为该剧本的容量上限，辅助记录为瓶颈解释。

### 拐点检测逻辑

对每个剧本采集的主导准则时序数据：

1. **滑窗均值**：取最近 5 分钟数据均值
2. **二阶差分阈值**：若两个连续 5 分钟窗口均值之差 > 上一个窗口均值 × 30%，标记拐点候选
3. **持续性确认**：连续 2 个窗口都满足拐点条件，确认为拐点
4. **拐点值**：取拐点候选发生时的自变量值（N、C、time）作为容量值

---

## §3.4 梯度真实语料库

5 个真实开源仓库，覆盖 3 语言 × 3 量级（小/中/大）。

| 编号 | 仓库 | 语言 | 量级 | 用途 |
| --- | --- | --- | --- | --- |
| L1 | `urfave/cli` | Go | Small（≈30K LOC） | 快速基线、剧本 A 存储测试默认 |
| L2 | `cobra-cli/cobra` | Go | Small-Medium（≈50K LOC） | 剧本 B Go 并发基线 |
| L3 | `prometheus/prometheus` | Go | Medium（≈500K LOC） | 剧本 B Go 高负载 |
| L4 | `apache/dubbo` | Java | Medium（≈400K LOC） | 剧本 B/C Java 通道 |
| L5 | `tokio-rs/tokio` | Rust | Medium（≈200K LOC） | 剧本 B/C Rust 通道 |

可选极限项（视磁盘容量决定是否纳入）：
- `kubernetes/kubernetes`（Go，≈3M LOC）—— 大概率触发 worker 沙箱 2GB 内存上限，作为压测边界用例

下载脚本设计（落到 `benchmarks/layer4_capacity/scripts/fetch-corpus.sh`）：

```bash
#!/usr/bin/env bash
# 从 GitHub 拉取语料并打包成 ZIP 放到本地缓存
set -euo pipefail
CORPUS_DIR=${CORPUS_DIR:-./.cache/corpus}
mkdir -p "$CORPUS_DIR"
while read -r name repo ref; do
  [ -d "$CORPUS_DIR/$name" ] || git clone --depth 1 --branch "$ref" "$repo" "$CORPUS_DIR/$name"
  (cd "$CORPUS_DIR" && zip -qr "${name}.zip" "$name")
done < corpus.txt
```

`corpus.txt` 形如 `urfave-cli https://github.com/urfave/cli main`，与 `config/corpus.json` 同步维护。

---

## §3.5 新增 Grafana 面板规格

补齐 v1 dashboard 缺失的 3 个面板，落到 `deployments/grafana/dashboards/performance.json`。

### 面板 1：Pending Jobs Over Time（按语言）

- 类型：Time series
- PromQL（待新增）：
  ```promql
  sum by (language) (codescalpel_pending_jobs)
  ```
- 实施时需新增 Prometheus 指标 `codescalpel_pending_jobs{language}`，数据源：Postgres `SELECT COUNT(*) FROM jobs WHERE status='pending' GROUP BY language`

### 面板 2：Advisory Lock Wait Time（按语言）

- 类型：Heatmap
- PromQL（待新增）：
  ```promql
  histogram_quantile(0.95, sum by (le, language) (rate(codescalpel_advisory_lock_wait_seconds_bucket[5m])))
  ```
- 实施时需新增 Histogram 指标 `codescalpel_advisory_lock_wait_seconds{language}`，在 `pkg/coordination/coordinator.go` 的 lock 获取前后埋点

### 面板 3：MinIO PUT Latency P95

- 类型：Time series
- PromQL（待新增）：
  ```promql
  histogram_quantile(0.95, sum by (le) (rate(codescalpel_minio_put_duration_seconds_bucket[1m])))
  ```
- 实施时需新增 Histogram 指标 `codescalpel_minio_put_duration_seconds`，在 `pkg/api/upload/handler.go:ConfirmUpload` 的 MinIO 调用前后埋点

> 备注：三个指标都需要在实施期新增到 `pkg/metrics/metrics.go`。本任务设计阶段仅声明依赖，不写代码。

---

## §3.6 容量基线报告模板

落到 `docs/perf-capacity-baseline.md`，每次跑完一轮容量探测后更新。模板结构：

```markdown
# Code-Scalpel 容量基线 — <YYYY-MM-DD>

## 测试环境
- 硬件：<CPU 型号 + 核心数> / <内存> / <磁盘类型与容量>
- 部署：docker-compose（commit <hash>）
- 数据库版本：Postgres 16, Neo4j 5 Community, MinIO <ver>
- 配置：GRAPH_WRITE_MAX_CONCURRENCY=1, Worker Go 2-4 / Java 1-2 / Rust 1-2

## 剧本 A — 存储容量上限
- 拐点：N_max = <数字>
- 主导瓶颈：<磁盘 / 元数据 / 列表查询> 之一
- 辅助现象：<列表 P95、写入 P95 等>
- 升级建议：<增加磁盘 / 加二级索引 / 引入对象存储分层>

## 剧本 B — 单语言 KG 分析并发上限
| 语言 | C_max | 主导瓶颈 | 辅助现象 |
| Go | … | … | … |
| Java | … | … | … |
| Rust | … | … | … |
- 综合建议：<把 GRAPH_WRITE_MAX_CONCURRENCY 调到 N / 拆 Neo4j 写入 Topic / …>

## 剧本 C — 多语言混合并发上限
- 拐点组合：(C_go=…, C_java=…, C_rust=…)
- 是否 Neo4j 是共享瓶颈：是 / 否
- 与单语言 C_max 的比值：<%>

## 剧本 D — Soak 稳定性
- 时长：<12h / 24h>
- 结论：稳 / 缓慢退化 / 不稳
- 若退化：<位置、速率、修复优先级>

## 复现命令
make capacity-A
make capacity-B LANG=go
make capacity-C
make capacity-D HOURS=12
```

---

## §3.7 实施清单（变更点）

| 文件 / 目录 | 变更类型 | 说明 |
| --- | --- | --- |
| `benchmarks/layer4_capacity/scripts/capacity_a_storage.js` | 新增 | 剧本 A k6 脚本 |
| `benchmarks/layer4_capacity/scripts/capacity_b_concurrency.js` | 新增 | 剧本 B（参数化 language） |
| `benchmarks/layer4_capacity/scripts/capacity_c_mixed.js` | 新增 | 剧本 C |
| `benchmarks/layer4_capacity/scripts/capacity_d_soak.js` | 新增 | 剧本 D |
| `benchmarks/layer4_capacity/scripts/fetch-corpus.sh` | 新增 | 语料下载 |
| `benchmarks/layer4_capacity/scripts/detect-knee.py` | 新增 | 拐点检测脚本 |
| `benchmarks/layer4_capacity/config/corpus.json` | 新增 | 语料清单 |
| `benchmarks/layer4_capacity/config/criteria.json` | 新增 | 4 准则阈值 |
| `benchmarks/layer4_capacity/README.md` | 新增 | 使用说明 |
| `pkg/metrics/metrics.go` | 修改 | 新增 3 个指标 |
| `pkg/coordination/coordinator.go` | 修改 | Advisory lock 等待时间埋点 |
| `pkg/api/upload/handler.go` | 修改 | MinIO PUT 延迟埋点 |
| `pkg/worker/worker.go` 或独立采集器 | 修改 | Pending jobs gauge |
| `deployments/grafana/dashboards/performance.json` | 修改 | 增 3 面板 |
| `Makefile` | 修改 | 新增 `capacity-A/B/C/D` targets |
| `docs/perf-capacity-baseline.md` | 新增 | 首版报告 |

## 回滚方案

实施阶段的变更绝大多数为纯新增（剧本脚本、语料、面板、报告）。涉及代码修改的 3 个指标埋点为低侵入，`git revert` 即可。无数据迁移、无配置破坏性变更。

## 验证方案（设计自验证 + 实施期验证）

设计自验证（本任务范围，在 `04-verification.md` 落实）：
- 每个剧本的"主导准则指标"在现有 Prometheus 或新增清单中存在
- 5 个语料 GitHub URL 抽样 HEAD 200
- 4 准则矩阵无空洞（每个剧本至少 1 个主导）
- PromQL 语法正确

实施期验证（不在本任务范围）：
- 4 剧本各跑一次小规模 smoke
- 拐点检测脚本对历史数据回放可识别已知拐点
- `docs/perf-capacity-baseline.md` 模板可被实际填充
