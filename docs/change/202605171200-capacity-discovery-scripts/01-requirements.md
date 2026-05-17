# 需求分析：容量发现测试工装（β 阶段）

## 文档信息

- Task ID: 202605171200-capacity-discovery-scripts
- 日期: 2026-05-17
- 级别: A 级
- 关联设计: `docs/change/202605171045-capacity-discovery-design/03-design.md` §3.2-3.7
- 上游任务: 202605171130-capacity-discovery-observability（α 观测打底）
- 下游任务: 202605171230-capacity-discovery-baseline-run（γ 真实跑测，未来开）

## 需求背景

α 任务已让 v2 设计 §3.5 所需的观测能力就绪（S3 埋点 + Pending Jobs 面板）。β 任务负责把 v2 设计 §3.2 的 4 个容量探测剧本、§3.4 的语料库、§3.7 的实施清单（除 α 部分）落地为可执行工装。

## 目标

1. **语料工装**：`fetch-corpus.sh` + `config/corpus.json`，可一键下载 5 个真实开源仓库并打包成 ZIP，落到本地缓存
2. **4 个 k6 容量剧本**：A 存储 / B 单语言并发 / C 多语言混合 / D Soak，沿用 v2 §3.2 的 ramp-up 曲线与停止条件
3. **拐点检测脚本**：`detect-knee.py`，实现 v2 §3.3 的滑窗均值 + 二阶差分 + 双窗确认算法
4. **准则配置**：`config/criteria.json`，4 准则的阈值（v2 §3.3 矩阵的数值化）
5. **入口与文档**：Makefile `capacity-A/B/C/D/fetch-corpus/detect-knee` targets + `layer4_capacity/README.md`

## 非目标

- **不做端到端 smoke run**——剧本的正确性由静态校验（语法 / 引用指标存在性）保证；真实跑测属于 γ 任务
- 不修改 α 已加的观测代码
- 不引入 Python 重型依赖（拐点检测仅用 stdlib 处理 CSV，避免 prometheus-client）
- 不写跑测自动化（GitHub Actions / Cron）——γ 阶段决定

## 输入输出

输入：
- v2 设计 §3.2-3.7
- α 已埋点的 3 个指标
- 现有 k6 脚本风格（`benchmarks/layer2_load/scripts/*.js`）

输出：
- `benchmarks/layer4_capacity/scripts/fetch-corpus.sh`
- `benchmarks/layer4_capacity/scripts/capacity_a_storage.js`
- `benchmarks/layer4_capacity/scripts/capacity_b_concurrency.js`
- `benchmarks/layer4_capacity/scripts/capacity_c_mixed.js`
- `benchmarks/layer4_capacity/scripts/capacity_d_soak.js`
- `benchmarks/layer4_capacity/scripts/detect-knee.py`
- `benchmarks/layer4_capacity/config/corpus.json`
- `benchmarks/layer4_capacity/config/criteria.json`
- `benchmarks/layer4_capacity/README.md`
- `Makefile` 追加 capacity-* targets
- 本任务 5 件套 + commands.md

## 影响范围

纯新增 + Makefile 末尾追加，不影响业务代码、不影响 v1 既有 benchmark / k6 / pprof。

## 约束条件

- k6 脚本沿用 `benchmarks/layer2_load/scripts/mixed_workload.js` 既有风格：custom Trend/Rate/Counter + `handleSummary` + `scenarios` + `thresholds`
- 环境变量命名沿用既有：`API_URL` / `AUTH_TOKEN` / `PROJECT_ID`；新增 `LANGUAGE` (B 剧本) / `SOAK_TARGET_VUS` (D 剧本) / `CORPUS_DIR`
- 拐点脚本仅用 Python 3 stdlib（csv / argparse / statistics），无 pip install
- Bash 脚本符合 `set -euo pipefail` 规范
- 所有脚本可独立调用，也可由 Makefile 编排

## 风险点

1. **k6 脚本无法独立验证业务正确性**：剧本依赖运行中的 server 和真实 PROJECT_ID / AUTH_TOKEN；本任务只能做语法校验（`k6 inspect` 或 `node --check`），症状级正确性留给 γ
2. **拐点脚本的 30% 阈值**：v2 §3.3 已声明为初始猜测值，本任务实现时支持 CLI flag 调阈
3. **语料下载**：5 个仓库总磁盘占用估约 5-8 GB（kubernetes 不在默认清单内），fetch-corpus.sh 必须支持只拉部分仓库
4. **PROJECT_ID 准备**：剧本 A 需要 N 个不同 project（或一个 project 反复 reset），剧本里只能引用 env 传入的 ID 列表，setup 逻辑在 README 里说明

## 验收标准

| 编号 | 验收项 | 判定方法 |
| --- | --- | --- |
| 1 | 9 个脚本/配置文件全部产出 | `ls benchmarks/layer4_capacity/{scripts,config}/` |
| 2 | bash 脚本语法正确 | `bash -n scripts/fetch-corpus.sh` |
| 3 | k6 脚本语法正确 | `k6 inspect scripts/capacity_*.js`（若 k6 未装则降级 `node --check`） |
| 4 | python 脚本可编译 | `python3 -m py_compile scripts/detect-knee.py` |
| 5 | JSON 合法 | `python3 -m json.tool < config/*.json` |
| 6 | Makefile 新增 targets 可枚举（不实跑） | `make -n capacity-A capacity-B capacity-C capacity-D fetch-corpus detect-knee` |
| 7 | README 含完整 prereqs / env 列表 / 三步上手命令 | 人工 review |
| 8 | 全仓库 `go build` 不退化 | exit 0（虽不动 Go 代码，回归保险） |
