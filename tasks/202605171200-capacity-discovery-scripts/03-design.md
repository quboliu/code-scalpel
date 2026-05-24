# 方案设计

## 文档信息

- Task ID: 202605171200-capacity-discovery-scripts
- 日期: 2026-05-17

## §3.1 总体方案

按 v2 设计 §3.7 的实施清单（去掉 α 已落地的部分），新增以下 9 个文件 + 1 处 Makefile 修改。所有内容在 `benchmarks/layer4_capacity/` 之下。

```text
benchmarks/layer4_capacity/
├── README.md
├── config/
│   ├── corpus.json
│   └── criteria.json
└── scripts/
    ├── fetch-corpus.sh
    ├── capacity_a_storage.js
    ├── capacity_b_concurrency.js
    ├── capacity_c_mixed.js
    ├── capacity_d_soak.js
    └── detect-knee.py
```

## §3.2 关键设计决策（v2 §3.2-3.6 之外的具体取舍）

### 决策 1：剧本 A 的"项目数变量"如何驱动

v2 设计提到"循环上传梯度语料"。具体实施有两种：

| 选项 | 优 | 劣 | 选择 |
| --- | --- | --- | --- |
| 预创建 N 个 project，剧本里轮转 | 真实，可看 PostgreSQL 元数据列表退化 | 需要 setup-projects.sh 预热 | ✅ |
| 单个 project 反复 upload + delete | 不需预热 | 测不到列表退化和元数据膨胀 | ❌ |

实施：剧本 A 接收 `PROJECT_IDS` env（逗号分隔），轮询消费。setup 由 README 提供说明（用 `for i in $(seq 1 100); do gh ... POST /projects; done` 等）。

### 决策 2：剧本 B 的 ramp-up 触发节奏

v2 设计："C 从 1 起，每 5 分钟 +1"。这是节奏，但**k6 不能很好表达"每 5 分钟新发起一个长任务"**——k6 的 VU 模型是请求并发，不是长驻 worker。

设计：用 k6 `constant-arrival-rate` executor，rate = 1 req / 5 min × C（即随时间线性增加 arrival rate）。每个 arrival 是一次 `POST /analyze`，server 端把任务排进队列，由真实 worker 池消化。这样测的是"分析任务排入速率"对应的容量。

### 决策 3：拐点检测脚本的输入格式

不直连 Prometheus，避免 pip 依赖；采用**从外部 `curl` 出 PromQL 结果 CSV 后离线分析**的方式：

```bash
make capacity-B LANGUAGE=go > run.log
python3 scripts/detect-knee.py --input timeseries.csv --primary pending_jobs --window 5m --threshold 0.3
```

CSV 格式：第一列时间戳（秒），后续列是各指标值。README 说明如何从 Prometheus 出 CSV（用 `promtool query range` 或 `curl /api/v1/query_range`）。

### 决策 4：Soak 剧本的"70% B 拐点"硬编码方式

D 剧本运行时还不知道 B 的 C_max。两条路：

| 方案 | 选择 |
| --- | --- |
| D 剧本自动跑 B → 取 70% → 跑 D | ❌ 复杂、不可控 |
| **D 剧本接 env `SOAK_TARGET_VUS`**，由调用方根据上次 B 结果手动设定 | ✅ |

### 决策 5：准则配置 JSON 是否生效到剧本？

剧本（JS / Python）需要读 criteria.json 才能强阈停止。设计：

- k6 脚本通过 `__ENV.CRITERIA_FILE`（默认 `config/criteria.json`）`JSON.parse(open(...))` 加载
- 拐点脚本通过 `--criteria-file` CLI flag 加载
- 不强依赖：如未提供，用脚本内置默认值

### 决策 6：fetch-corpus 是否打 ZIP

v2 设计提到打 ZIP 上传。但 `git clone` 后直接 `cd` + `zip` 简单，且与"上传"的真实数据形态一致。设计采用：clone → zip → 保留 ZIP（删除 clone 目录可选）。

## §3.3 文件级设计（concise，详细内容看实施时的实际产出）

### `config/corpus.json`

5 个仓库描述：name / repo URL / ref / language / scale。

### `config/criteria.json`

参照 v2 §3.3 的 4 准则；阈值含：
- error_rate_threshold (5xx > 1%)
- p95_latency_seconds_default (5.0)
- pending_jobs_multiplier (2.0)
- pending_jobs_sustain_minutes (5)
- disk_usage_threshold (0.85)
- cpu_threshold (0.80)
- memory_threshold (0.80)
- advisory_lock_wait_seconds_mean (30)
- rss_growth_pct_per_hour (5.0)
- knee_window_minutes (5)
- knee_second_diff_pct (0.30)
- knee_confirm_windows (2)

### `scripts/fetch-corpus.sh`

读 `config/corpus.json`，shallow clone 每个仓库到 `${CORPUS_DIR}/<name>/`，打包为 `${CORPUS_DIR}/<name>.zip`。支持 `--only <name>` 拉单个仓库。已存在则跳过。

### `scripts/capacity_a_storage.js`

- Executor: `ramping-arrival-rate`
- ramp: 1 req/min × 10 min → 2 → 4 → 8 → 16 → 32（指数）
- 每 arrival 走完整 upload-url + ConfirmUpload 链路
- thresholds：error_rate < 1%，列表 API P95 < 5s
- handleSummary 输出每分钟新增项目数、累计项目数、各阶段 P95

### `scripts/capacity_b_concurrency.js`

- Executor: `ramping-arrival-rate`
- ramp: 1 / 5 min → 2 → 3 → 4 → ... 直到 thresholds 触发
- `LANGUAGE` env 选 go / java / rust
- 每 arrival 走 `POST /analyze`
- thresholds：基础 5xx < 1%，p95 analyze < 5s
- 实际拐点判定靠拐点脚本对 Prometheus 数据离线分析

### `scripts/capacity_c_mixed.js`

- 3 个 `scenarios`，分别 go / java / rust，权重 4:2:2（参考 mixed_workload.js）
- 各自 ramping-arrival-rate

### `scripts/capacity_d_soak.js`

- Executor: `constant-arrival-rate`，rate = `__ENV.SOAK_TARGET_VUS`
- 运行时长 `__ENV.SOAK_HOURS`（默认 12）
- thresholds：rss_growth_pct_per_hour < 5%，p95 漂移 < 2× 初值

### `scripts/detect-knee.py`

- 输入：CSV 时序 + criteria.json
- 算法：滑窗均值（window_minutes 配置） → 二阶差分 → 阈值（second_diff_pct） → 双窗确认
- 输出：拐点时间戳 + 自变量值（X 坐标）；如无拐点输出 "no knee detected"
- CLI: `--input` `--primary-col` `--criteria-file` `--window-minutes` `--threshold`

### `README.md`

- prereqs 清单（k6 安装命令、python3 验证、磁盘要求）
- 三步上手：拉语料 → 启 docker-compose → 跑剧本
- 每个剧本的 env 表
- 跑完如何从 Prometheus 出 CSV
- 如何调拐点阈值
- 与 v1 layer1/2/3 的关系说明

### Makefile 新增

```makefile
capacity-A:
	k6 run benchmarks/layer4_capacity/scripts/capacity_a_storage.js
capacity-B:
	k6 run -e LANGUAGE=$(LANGUAGE) benchmarks/layer4_capacity/scripts/capacity_b_concurrency.js
capacity-C:
	k6 run benchmarks/layer4_capacity/scripts/capacity_c_mixed.js
capacity-D:
	k6 run -e SOAK_HOURS=$(SOAK_HOURS) benchmarks/layer4_capacity/scripts/capacity_d_soak.js
fetch-corpus:
	bash benchmarks/layer4_capacity/scripts/fetch-corpus.sh
detect-knee:
	python3 benchmarks/layer4_capacity/scripts/detect-knee.py $(ARGS)
```

## §3.4 兼容性

- 不修改任何 v1 / α 已有文件（除 Makefile 追加 targets）
- 新增脚本独立可调用
- 即使不装 k6，也不影响 `go build` / `go test`

## §3.5 回滚方案

`git revert <commit>` 即可，纯加法。

## §3.6 验证方案（本任务范围 = 静态校验）

| 检查 | 方法 |
| --- | --- |
| bash 语法 | `bash -n` |
| k6 语法 | `k6 inspect`（若本机有 k6）或 `node --check`（fallback） |
| python 编译 | `python3 -m py_compile` |
| JSON 合法 | `python3 -m json.tool` |
| Makefile 可枚举 | `make -n capacity-A capacity-B capacity-C capacity-D fetch-corpus detect-knee` |
| 全仓 `go build ./...` | exit 0（回归保险） |

详见 04-verification.md。
