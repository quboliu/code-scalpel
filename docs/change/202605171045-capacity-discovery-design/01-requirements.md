# 需求分析：容量上限发现压测设计

## 文档信息

- Task ID: 202605171045-capacity-discovery-design
- 日期: 2026-05-17
- 级别: A 级（常规任务，5 件套全出）
- 关联前序: `docs/change/202604091030-perf-benchmark-system/`（v1 压测能力体系）
- 关联参考: `docs/perf-plan-draw-v2.md`（draw-v2 性能方法论）

## 需求背景

v1 已交付完整的 6 层压测能力（单元 benchmark / k6 负载脚本 / 集成 benchmark / profiling / CI 回归 / Grafana dashboard），解决了"能不能测"问题。

本次需求是要回答两个具体的业务问题：

1. **code-scalpel 当前架构下，最大能容纳多少个上传项目？**
2. **最大能支持多少个并发的项目同时进行知识图谱分析？**

v1 的 k6 脚本（`graph_queries.js`、`mixed_workload.js`）采用固定 VU 数 + 固定时长，目标是 SLO 验证；不具备渐进加压找拐点的能力，无法直接回答上述两个问题。

## 目标

1. **4 个容量探测剧本**：存储容量、单语言并发分析、多语言并发分析、长时稳定性（Soak）
2. **多准则拐点判定矩阵**：4 个准则（错误率 / P95 延迟 / 队列堆积 / 资源饱和）映射到每个剧本的主导准则与辅助准则
3. **梯度真实语料库**：5 个真实开源仓库覆盖 small / medium / large 三档，并跨 Go / Java / Rust 三语言
4. **容量基线报告模板**：每个剧本产出"拐点值 + 主导瓶颈 + 升级建议"三段式结论
5. **补齐 v1 dashboard 缺失的可观测面板**：Advisory Lock 等待、Pending Jobs 趋势、MinIO PUT 延迟

## 非目标

- 不重建 v1 已落地的 6 层体系——本任务复用 v1 全部资产
- 不评估多节点 Kubernetes 部署——本期仅 docker-compose 单机
- 不修改业务代码以提升性能——本期仅做容量发现，优化属于下一期
- **本任务不实施剧本**——本任务产出设计文档；剧本落地与真实跑测另开任务
- 不外推到生产规格——只输出"当前本机规格下"的容量，外推留给下游任务

## 输入输出

### 输入

- v1 已建的 6 层压测体系（benchmarks/ 目录、grafana dashboard、metrics）
- 现有 14 个 docker-compose 服务（worker pool、Neo4j Community、Postgres advisory lock、MinIO）
- 真实开源仓库语料（外部下载）

### 输出

| 输出 | 落地位置 |
| --- | --- |
| 4 份剧本设计（含 ramp-up 曲线、停止条件、需采集指标） | `03-design.md` §3.2 |
| 多准则判定矩阵 | `03-design.md` §3.3 |
| 梯度语料清单（5 个仓库 + 下载脚本设计） | `03-design.md` §3.4 |
| 新增 Grafana 面板规格（含 PromQL） | `03-design.md` §3.5 |
| 容量报告模板 | `03-design.md` §3.6 |
| 后续实施任务的变更点清单 | `03-design.md` §3.7 |

## 影响范围

设计阶段（本任务）：纯文档新增，不动代码。

未来实施阶段（不在本任务范围）将涉及：

- 新增 `benchmarks/layer4_capacity/scripts/*.js` — 4 个 k6 剧本
- 新增 `benchmarks/layer4_capacity/config/corpus.json` — 语料清单
- 新增 `benchmarks/layer4_capacity/scripts/fetch-corpus.sh` — 下载脚本
- 修改 `deployments/grafana/dashboards/performance.json` — 增补 3 个面板
- 视情况新增 2-3 个 Prometheus 指标（Advisory Lock 等待时间、MinIO PUT 延迟）
- 新增 `docs/perf-capacity-baseline.md` — 容量基线报告

## 约束条件

- 测试环境固定为本地 docker-compose（`deployments/docker-compose.yml`）单机
- Worker 池配置遵循当前默认：Go 2-4 / Java 1-2 / Rust 1-2
- Neo4j 写并发遵循当前 `GRAPH_WRITE_MAX_CONCURRENCY=1`（讨论但不擅自改）
- 语料以真实开源仓库为主，不使用合成代码生成器
- 单次剧本执行时间不超过 2 小时（Soak 剧本除外，目标 12-24h）

## 风险点

1. **单机数字不可外推**：本机硬件规格不等于生产规格，容量结论只能解释为"该规格下的"
2. **Neo4j Community 写并发限制**：现有 advisory lock 是串行写，极限场景的瓶颈很可能是这把锁，而非 Neo4j 本身
3. **真实开源仓库代码结构不均匀**：大型仓库（如 kubernetes）可能直接触发 OOM 或 worker 沙箱 Memory 2GB 限制，需要预先抽样确认每个仓库的可分析性
4. **MinIO 单机磁盘容量**：存储容量剧本会快速吃满本机磁盘，必须在剧本中设置磁盘水位停止条件
5. **测试期间业务不可用**：剧本会重度占用本机 CPU/内存，必须在隔离环境跑，不能在开发机日常使用时启动
6. **缺失观测指标**：当前没有 Advisory Lock 等待时间指标，本任务需在设计中明确"实施时需补的指标"，否则拐点判定会缺数据

## 验收标准

| 编号 | 验收项 | 判定方法 |
| --- | --- | --- |
| 1 | 4 份剧本设计完整，含 ramp-up 曲线 / 停止条件 / 主导准则 | `03-design.md` 包含 4 个剧本章节 |
| 2 | 判定准则矩阵覆盖 4 准则 × 4 剧本 | `03-design.md` 含矩阵表 + 文字注解 |
| 3 | 5 个梯度真实仓库选定，含 LOC / 文件数 / 语言分布 | `03-design.md` 含语料清单表 |
| 4 | 新 Grafana 面板规格完整，含 PromQL | `03-design.md` 含面板配置 |
| 5 | 容量基线报告模板可读可用 | `03-design.md` 含模板 |
| 6 | 文档通过 dry-run：指标存在性核对、语料 URL 可访问性 | `04-verification.md` 记录核对结果 |
| 7 | 实施清单可直接转下一任务 | `03-design.md` 含变更点表 |
