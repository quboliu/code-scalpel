# 交付总结与闭环

## 文档信息

- Task ID: 202605171045-capacity-discovery-design
- 日期: 2026-05-17
- 级别: A 级
- 关联前序: 202604091030-perf-benchmark-system

## 变更说明

### 改了什么

为回答两个具体业务问题——"最大支持多少上传项目"和"最大支持多少并发 KG 分析"——产出了 **Layer 4 容量探测** 的完整设计文档（5 件套 + commands 记录）。

本任务**只产出文档，零代码改动**。剧本实施、指标埋点、Grafana 面板修改、跑测均由下一任务承接。

### 为什么这么改

v1（`202604091030-perf-benchmark-system`）已经把"压测能力基础设施"做完了——6 层体系全部就位，开发者可以一键跑 benchmark 和 SLO 验证。

但 v1 解决的是"能不能测"，不是"测出极限值"。v1 的 k6 脚本是固定 VU 数 + 固定时长，目标是 SLO 通过/失败判定，无法回答"上限在哪"。本任务在 v1 基础上补 Layer 4，专门回答容量问题。

### 改动了哪些文件

新增（6 个，全在 `docs/change/202605171045-capacity-discovery-design/` 下）：

- `01-requirements.md` — 需求分析
- `02-current-state.md` — 现状分析（v1 已建 + 差距清单）
- `03-design.md` — 方案设计（4 剧本 / 准则矩阵 / 语料 / 面板 / 报告模板 / 实施清单）
- `04-verification.md` — 设计自验证
- `05-delivery.md` — 本文档
- `commands.md` — 命令与工具记录

修改：无。

### 配置变更

无。

### 接口变更

无。设计文档中规划了 3 个新增 Prometheus 指标（`pending_jobs` / `advisory_lock_wait` / `minio_put_duration`），但**实施由下一任务负责**。

### 回滚预案

`git revert` 即可。纯文档新增。

---

## 闭环验收

### 需求是否完成

✅ 完成。

### 验收项逐条检查（对应 01-requirements.md §验收标准）

| 编号 | 验收项 | 结果 | 证据 |
| --- | --- | --- | --- |
| 1 | 4 份剧本设计完整 | ✅ | `03-design.md` §3.2 含 A/B/C/D 完整剧本 |
| 2 | 4 准则 × 4 剧本矩阵 | ✅ | `03-design.md` §3.3 矩阵 + 文字注解 |
| 3 | 5 个梯度真实仓库选定 | ✅ | `03-design.md` §3.4，L2 仓库路径在 `04-verification.md` §4.1 已修正 |
| 4 | 新 Grafana 面板规格 + PromQL | ✅ | `03-design.md` §3.5（PromQL 在 `04-verification.md` §4.1 通过语法核对） |
| 5 | 容量基线报告模板 | ✅ | `03-design.md` §3.6 |
| 6 | 文档通过 dry-run | ✅ 含已知缺口 | `04-verification.md` §4.1 全部通过；2 项指标需实施期补，已显式声明 |
| 7 | 实施清单可转下一任务 | ✅ | `03-design.md` §3.7 含完整变更点表 |

### 验证证据

- v1 文档完整阅读核对（确认无重复劳动）：`docs/change/202604091030-perf-benchmark-system/{01,03,05}.md`
- 服务拓扑事实核对：`deployments/docker-compose.yml`（14 服务）
- 现有 metrics 核对：`pkg/metrics/metrics.go`
- 现有 k6 脚本核对：`benchmarks/layer2_load/scripts/{graph_queries.js, mixed_workload.js}`
- 语料仓库 URL 抽样核对（见 04-verification.md §4.1）

### 遗留问题

1. **剧本实施未开始**——属于下一任务的范围，本任务仅设计
2. **3 个新增指标的埋点设计**——本任务给出指标名与位置，具体埋点代码由下一任务实现
3. **node_exporter / cAdvisor 部署状态**——本任务未核实 docker-compose 是否已包含；实施任务的第一步是确认或补部署
4. **拐点检测的 30% 阈值**——初始猜测值，需在首次跑测后用真实数据校准
5. **容量结论的硬件归因**——单机本地数字不可外推到生产，需在报告模板里明确硬件 fingerprint

### 上线建议

可直接合入 main 分支（纯文档无业务风险）。建议合入后**立即开下一任务** `202605171XYZ-capacity-discovery-implementation` 承接剧本落地与跑测。

### 后续待办

按优先级：

1. **P0** — 新开"容量发现实施"任务，按 §3.7 实施清单执行
2. **P0** — 实施任务第一步：补足 3 个新 Prometheus 指标 + 核实 node_exporter/cAdvisor
3. **P1** — 4 剧本分别 smoke run（5 分钟版）
4. **P1** — 真实 ramp-up 跑测，填充 `docs/perf-capacity-baseline.md` 首版
5. **P2** — 拐点检测脚本阈值校准（用首版数据反推合理阈值）
6. **P2** — 若 Neo4j 写并发被确认为剧本 B 的主导瓶颈，单独开 `GRAPH_WRITE_MAX_CONCURRENCY` 调优实验任务
7. **P3** — 把容量发现纳入 CI 周报（与 v1 的回归检测互补）
