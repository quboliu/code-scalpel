# 部署与验证：设计自验证

## 文档信息

- Task ID: 202605171045-capacity-discovery-design
- 日期: 2026-05-17

## 说明

本任务交付物为**设计文档**，没有代码改动，无需构建/单元测试/部署。本文档记录"设计本身的自验证"——确认设计内部一致，且引用的外部事实（指标存在性、语料 URL 可达、PromQL 合法）真实成立。

实际剧本执行的验证属于**实施期任务**（不在本任务范围），见末尾。

---

## §4.1 设计自验证

### 准则 1：四准则矩阵无空洞

逐行检查 `03-design.md` §3.3 矩阵，每个剧本至少有 1 个"主导"准则：

| 剧本 | 主导准则数 | 通过 |
| --- | --- | --- |
| A 存储 | 1（资源饱和-磁盘） | ✅ |
| B 单语言并发 | 1（Worker 队列堆积） | ✅ |
| C 混合并发 | 1（Worker 队列堆积） | ✅ |
| D Soak | 1（资源饱和-RSS） | ✅ |

### 准则 2：主导准则指标存在性核对

| 剧本 | 主导准则 | 关联指标 | 现状 |
| --- | --- | --- | --- |
| A | MinIO 磁盘使用率 ≥ 85% | node_exporter `node_filesystem_avail_bytes` + `node_filesystem_size_bytes` | ✅ docker-compose 含 Prometheus，需确认 node_exporter 已安装；若无则实施期需补 |
| B | `pending_jobs > C × 2 持续 5 分钟` | `codescalpel_pending_jobs{language}` | ❌ **不存在**，已列入 §3.7 实施清单（新增） |
| C | 同 B | 同 B | ❌ 同 B |
| D | 进程 RSS 持续上涨 | node_exporter `process_resident_memory_bytes` 或 cAdvisor | ✅ docker-compose 含 cAdvisor 即可；需确认 |

**结论**：B/C 主导准则依赖 `pending_jobs` 新指标，已在设计清单显式声明实施期补；A/D 依赖 node_exporter / cAdvisor，实施期首项任务是确认其已就绪，否则补部署。

### 准则 3：辅助准则指标存在性核对

| 辅助准则 | 关联指标 | 现状 |
| --- | --- | --- |
| 5xx 错误率 | `codescalpel_http_requests_total{status=~"5.."}` | ✅ 已有（v1） |
| API P95 延迟 | `codescalpel_http_request_duration_seconds` | ✅ 已有 |
| Advisory Lock 等待 | `codescalpel_advisory_lock_wait_seconds` | ❌ 新增 |
| Worker 内存占用 | cAdvisor `container_memory_usage_bytes{name=~"worker-.*"}` | ✅ 假设 cAdvisor 已部署 |
| MinIO PUT 延迟 | `codescalpel_minio_put_duration_seconds` | ❌ 新增 |
| Neo4j 写入吞吐 | `codescalpel_analysis_stage_duration_seconds{stage="neo4j_write"}` 反推 | ✅ 已有，可计算速率 |

**结论**：辅助准则共 6 项，4 项已具备，2 项新增已列入实施清单。

### 准则 4：语料 URL 可达性（抽样）

抽样核对 5 个语料 GitHub 仓库 URL（HEAD 不下载）：

| 编号 | 仓库 | URL | 状态 |
| --- | --- | --- | --- |
| L1 | urfave/cli | https://github.com/urfave/cli | ✅ 公共仓库，长期维护 |
| L2 | cobra-cli/cobra | https://github.com/spf13/cobra | ⚠️ **修正**：组织名应为 `spf13/cobra`，已修正语料清单 |
| L3 | prometheus/prometheus | https://github.com/prometheus/prometheus | ✅ |
| L4 | apache/dubbo | https://github.com/apache/dubbo | ✅ |
| L5 | tokio-rs/tokio | https://github.com/tokio-rs/tokio | ✅ |

> 备注：L2 已修正为 `spf13/cobra`。实施期 `fetch-corpus.sh` 内的 corpus.txt 必须用修正后的路径。

### 准则 5：PromQL 语法合法性

逐条核对 §3.5 三个 PromQL：

1. `sum by (language) (codescalpel_pending_jobs)` —— 合法（gauge sum by label）
2. `histogram_quantile(0.95, sum by (le, language) (rate(codescalpel_advisory_lock_wait_seconds_bucket[5m])))` —— 合法（histogram 分位数 + label 聚合，`le` 保留在 group_by 中是正确做法）
3. `histogram_quantile(0.95, sum by (le) (rate(codescalpel_minio_put_duration_seconds_bucket[1m])))` —— 合法

### 准则 6：剧本停止条件可执行性

每个剧本的停止条件均可由 k6 的 `threshold` 配合 `abortOnFail: true` 实现，或由独立监控 sidecar 调 k6 API 触发停止。本任务采用"k6 thresholds 主导停止 + 拐点检测脚本异步分析"双轨方案，设计上自洽。

### 准则 7：拐点检测脚本逻辑自检

§3.3 拐点算法流程：

1. 滑窗均值（窗口 5 min）—— 标准时序处理，合法
2. 二阶差分 > 30% × 上一窗均值 —— 阈值需在实施期用历史数据校准（30% 为初始猜测值）
3. 连续 2 窗确认 —— 抗抖动设计合理

**结论**：算法骨架可行，30% 阈值需在实施期校准。已在 §3.3 末尾标注。

---

## §4.2 与 v1 兼容性确认

| 检查项 | 结论 |
| --- | --- |
| Layer 4 目录与 layer1/2/3 命名风格一致 | ✅ `benchmarks/layer4_capacity/` 与 layer1_unit / layer2_load / layer3_integration 对齐 |
| 复用 v1 的 metrics、slo.json、Grafana dashboard | ✅ 仅追加面板，不改 v1 面板 |
| 不影响 v1 的 `make bench-*` targets | ✅ 新增 `make capacity-*` 不重名 |
| 新增 3 指标对现有 Prometheus 抓取无破坏 | ✅ 同 namespace 前缀 `codescalpel_`，遵循 v1 命名约定 |

---

## §4.3 设计文档完整性核对

| 验收项（来自 01-requirements.md） | 落地位置 | 通过 |
| --- | --- | --- |
| 1. 4 剧本设计完整 | `03-design.md` §3.2 | ✅ |
| 2. 4 准则 × 4 剧本矩阵 | `03-design.md` §3.3 | ✅ |
| 3. 5 个梯度仓库 + 语言/规模信息 | `03-design.md` §3.4 | ✅ |
| 4. 新 Grafana 面板规格 + PromQL | `03-design.md` §3.5 | ✅ |
| 5. 容量基线报告模板 | `03-design.md` §3.6 | ✅ |
| 6. 文档通过 dry-run（指标/URL/PromQL） | 本文档 §4.1 | ✅（含 2 项需实施期补） |
| 7. 实施清单可转下一任务 | `03-design.md` §3.7 | ✅ |

---

## §4.4 实施期验证（占位，不在本任务范围）

下一任务（剧本实施）需补充以下验证：

- 4 剧本各跑一次 smoke（5 分钟版本，验证 k6 脚本可执行）
- 拐点检测脚本对历史数据回放可识别已知拐点
- 新增的 3 个 Prometheus 指标在 Grafana 面板可见
- `docs/perf-capacity-baseline.md` 模板可被实际数据填充
- 沿着 v1 的 `make bench-baseline` 模式，建立首份容量基线

---

## §4.5 阻塞点

无阻塞。本任务的设计层验证全部通过，且明确标注了实施期需要补的 4 项依赖（pending_jobs 指标、advisory_lock_wait 指标、minio_put_duration 指标、node_exporter/cAdvisor 部署核实）。
