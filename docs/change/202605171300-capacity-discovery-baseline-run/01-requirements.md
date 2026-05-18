# 需求分析：容量发现首版基线跑测（γ 阶段）

## 文档信息

- Task ID: 202605171300-capacity-discovery-baseline-run
- 日期: 2026-05-17
- 级别: A 级
- 关联前序: α `202605171130-capacity-discovery-observability` + β `202605171200-capacity-discovery-scripts`
- 关联设计: `docs/change/202605171045-capacity-discovery-design/03-design.md`

## 需求背景

α/β 阶段把"测什么 / 怎么测"的工装做齐了，但都只到**静态校验**层级。γ 是把它**真跑起来**，回答业务问题：

1. 本机 docker-compose 单机下，最大能容纳多少上传项目？
2. 最大并发 KG 分析任务数（按 Go / Java / Rust 单语言 + 混合）？

并产出 `docs/perf-capacity-baseline.md` 首版基线。

## 目标

1. 起 docker-compose 全栈，验证 α 三面板（203 / 503 / 701）能采到真实数据
2. 用 `setup-projects.sh` 批建若干测试 project + 真传 ZIP 到 MinIO（解决 β 发现的 ConfirmUpload 必须 MinIO 有对象的硬约束）
3. 4 剧本各做 5 分钟 smoke run，确认端到端跑通
4. 至少 B（单语言）和 C（多语言）做正式跑测；A 视设计修复完成度跑测；D Soak 视时间决定是否跑
5. 从 Prometheus 出 CSV，用 `detect-knee.py` 算拐点
6. 填 `docs/perf-capacity-baseline.md` 首版
7. 基于真实数据校准 `criteria.json` 的 `knee_detection.second_diff_pct`

## 非目标

- 不在本任务做剧本 A 的彻底重设计——若发现严重缺陷，开独立修复任务
- 不重构 v1 / α / β 已交付资产
- 不对剧本结论做生产推论——基线只反映本机硬件

## 输入输出

输入：
- 已有的 docker-compose、5 个 docker 镜像（**注意：server 镜像需要在 α 后重 build**）
- α / β 全部产出
- 用户安装的 k6

输出：
- `benchmarks/layer4_capacity/scripts/setup-projects.sh`（新增工装）
- `docs/perf-capacity-baseline.md`（新增基线报告）
- 至少 3 个 Prometheus 导出 CSV（B-go / B-java / C 混合）
- 至少 3 份 `detect-knee.py` JSON 输出
- 必要时：`criteria.json` 阈值校准 commit
- 必要时：`capacity_a_storage.js` 设计缺陷修复 commit
- 本任务 5 件套 + commands.md

## 影响范围

- **代码层**：仅新增 `setup-projects.sh` + 可能修 `capacity_a_storage.js`；可能微调 `criteria.json`
- **运行时**：在本机长时间占用 CPU / 内存 / 磁盘
- **数据**：剧本结束后留下 N 个测试 project + N 个 ZIP 在 MinIO + N 个 job 行在 Postgres + 部分图数据在 Neo4j；不主动清理，留作复盘语料

## 约束条件

- 本机 docker-compose 单机，不动配置
- Worker 池配置遵循 docker-compose 默认（Go 2-4 / Java 1-2 / Rust 1-2）
- `GRAPH_WRITE_MAX_CONCURRENCY=1` 保持默认
- 跑测期间不在同一机器上做其它高负载工作

## 风险点

1. **server 镜像未含 α 改动**：必须先 `make docker-build`，否则 S3 埋点 + Pending Jobs 数据不会出现
2. **β 的 capacity_a_storage.js 设计缺陷**：ConfirmUpload 会调 ObjectExists；当前剧本对预存 project 发 ConfirmUpload 但没真 PUT，会得 404 而非真容量信号。已在 §3 决策中给出处理路径
3. **真上传会大量占磁盘**：5 个语料 ZIP 总计 5-8GB，再 × N 个 project 复制，可能压爆磁盘。setup-projects.sh 用同一个最小 ZIP（urfave-cli ≈ 30K LOC，几 MB）重复挂到所有 project，避免磁盘暴涨
4. **k6 输出量大**：5 分钟 smoke + 60 分钟正式跑会刷大量日志，需重定向到文件
5. **Prometheus 抓取间隔**：默认 15s，剧本 B 每 5 分钟换一档；CSV 导出按 15s step
6. **拐点 30% 阈值是猜测**：首次跑完必须校准

## 验收标准

| 编号 | 验收项 | 判定 |
| --- | --- | --- |
| 1 | docker-compose 14 服务全部 healthy | `docker compose ps` 全 `running (healthy)` 或 `running` |
| 2 | Grafana panel 203 / 503 / 701 三者均有真实数据 | 浏览器肉眼或 PromQL 直查（非零） |
| 3 | setup-projects.sh 跑完，至少 12 个 project（Go/Java/Rust 各 4）+ 真 ZIP 上传成功 | jq 解析输出 env 文件 |
| 4 | 4 剧本各 smoke 5 分钟跑完 | k6 退出码 0 或受控停止 |
| 5 | 至少 B（go） 正式跑完，CSV 导出，拐点算出（或显式说明"未观察到拐点"） | `detect-knee.py` 输出 JSON |
| 6 | `docs/perf-capacity-baseline.md` 首版含三段式结论 | 至少剧本 B-go 一节填实 |
| 7 | 全程命令与决策落到 `commands.md` | 完整 |
