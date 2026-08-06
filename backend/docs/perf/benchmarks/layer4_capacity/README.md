# Layer 4 — Capacity Discovery

> 在 v1 已建的 1-3 层压测能力之上（unit / load / integration），针对**容量上限**专题设计。
> 设计文档：`tasks/202605171045-capacity-discovery-design/`
> 实施任务：α `202605171130-capacity-discovery-observability` + β `202605171200-capacity-discovery-scripts`

回答两个具体问题：

1. **本机能容纳多少个上传项目？** → 剧本 A
2. **最大并发 KG 分析数？** → 剧本 B（单语言） / C（多语言混合）

外加剧本 D（Soak）验证长时稳定性。

---

## 目录结构

```text
docs/perf/benchmarks/layer4_capacity/
├── README.md                       本文件
├── config/
│   ├── corpus.json                 5 个真实开源仓库描述
│   └── criteria.json               4 准则阈值 + 拐点参数
└── scripts/
    ├── fetch-corpus.sh             下载并打包语料
    ├── capacity_a_storage.js       剧本 A k6 脚本
    ├── capacity_b_concurrency.js   剧本 B k6 脚本
    ├── capacity_c_mixed.js         剧本 C k6 脚本
    ├── capacity_d_soak.js          剧本 D k6 脚本
    └── detect-knee.py              滑窗 + 二阶差分拐点检测
```

---

## 前置条件

| 工具 | 用途 | 安装 |
| --- | --- | --- |
| `k6` | 跑剧本 | macOS: `brew install k6` / Debian: `sudo apt install k6` |
| `python3` | 拐点检测 | 系统自带（要求 ≥ 3.8） |
| `git` / `bash` / `zip` / `jq` | 语料下载 | 系统通常自带 |
| `curl` 或 `promtool` | 从 Prometheus 出 CSV | 后者随 Prometheus 一并装 |
| 本机磁盘 | 语料 ≈ 5-8 GB；剧本 A 运行需 ≥ 50 GB 自由空间 | — |

服务端：必须先把 `deployments/docker-compose.yml` 起来（API server / Worker / PostgreSQL / Neo4j / MinIO / Prometheus / Grafana），并确保 α 阶段的 Pending Jobs 面板 (id 701) 和 S3 操作延迟面板 (id 503) 都能看到数据。

---

## 三步上手

### 1. 拉语料

```bash
make fetch-corpus
# 或带过滤
CORPUS_DIR=$HOME/cache/corpus bash benchmarks/layer4_capacity/scripts/fetch-corpus.sh --only urfave-cli
```

### 2. 起服务 + 创建测试 project

剧本 B/C/D 需要预先创建 N 个 project（每个 project 对应 corpus 中的一个仓库）。本任务暂不内置 setup-projects.sh —— 推荐做法：

```bash
# 起服务（带 Prometheus / Grafana）
docker-compose -f deployments/docker-compose.yml up -d

# 登录拿 token
export AUTH_TOKEN=$(curl -sX POST http://localhost:8080/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"...","password":"..."}' | jq -r .token)

# 为每个语言创建若干 project（脚本由你按 corpus.json 写循环）
# 输出 PROJECT_IDS_GO / _JAVA / _RUST 三个逗号分隔的 UUID 列表
```

### 3. 跑剧本

```bash
# 剧本 A — 存储容量（需 PROJECT_IDS 含至少 64 个 UUID）
export PROJECT_IDS=uuid1,uuid2,...
make capacity-A

# 剧本 B — Go worker 单语言并发
export PROJECT_IDS_GO=uuid1,uuid2,uuid3,uuid4
make capacity-B LANGUAGE=go

# 同理 Java / Rust
make capacity-B LANGUAGE=java
make capacity-B LANGUAGE=rust

# 剧本 C — 多语言混合
make capacity-C

# 剧本 D — Soak（需先跑完 B 拿 C_max，再设 SOAK_TARGET_VUS）
SOAK_TARGET_VUS=4 SOAK_HOURS=12 make capacity-D
```

剧本运行时观察 Grafana panel 701（Pending Jobs Over Time）+ 203（写槽竞争 P95） + 503（S3 操作延迟），获得拐点直观印象。

---

## 拐点判定（离线分析）

剧本本身不内置自动停止——它们持续加压直到 k6 thresholds 触发。**真正的拐点判定**是事后用 Prometheus 数据离线分析：

### 步骤 1：导出时序为 CSV

```bash
# 例：剧本 B 跑完后，导出过去 90 分钟 Go pending_jobs 趋势
START=$(($(date +%s) - 5400))
END=$(date +%s)
curl -s "http://localhost:9090/api/v1/query_range?\
query=codescalpel_worker_job_queue_depth{language=\"go\"}&\
start=${START}&end=${END}&step=15" \
  | jq -r '.data.result[0].values[] | [.[0], .[1]] | @csv' \
  | (echo "timestamp_s,pending_jobs"; cat) > run-b-go.csv
```

### 步骤 2：跑拐点检测

```bash
make detect-knee ARGS="--input run-b-go.csv --primary-col pending_jobs \
    --criteria-file benchmarks/layer4_capacity/config/criteria.json"
```

输出 JSON 含拐点时间戳和该时刻的 pending_jobs 值。把时间戳映射回剧本 ramp-up 表，得到 C_max。

### 步骤 3：调阈

`criteria.json` 的 `knee_detection.second_diff_pct` 默认 0.30 为初始猜测值。**首次跑测后必须用真实数据校准**——查看检测结果，如有大量假阳性，调高；如错过明显拐点，调低。

---

## 与 v1 + α 的关系

| 层 | 角色 | 复用 |
| --- | --- | --- |
| Layer 1（v1） | 微观单元 benchmark | 不直接使用，但若 Layer 4 拐点指向某个热路径，回归到 Layer 1 加深 profiling |
| Layer 2（v1） | SLO 验证（固定 VU） | 与 Layer 4 不重叠：Layer 2 验证"承诺水位通过"，Layer 4 找"未承诺水位的上限" |
| Layer 3（v1） | 集成 pipeline benchmark | 同上 |
| α 观测打底（本仓） | 3 个关键指标 + 1 个新 Grafana 面板 | Layer 4 直接消费 |
| β 测试工装（本仓） | 4 剧本 + 拐点 + 语料 | 本目录 |
| γ 跑测与基线（未来） | 真实跑 + 填 `docs/perf/capacity-baseline.md` | 待新任务 |

---

## 已知限制

- **PROJECT_IDS 预创建是手工活**：本任务未自动化，γ 阶段考虑加 `setup-projects.sh`
- **剧本 A 实际跳过浏览器 PUT**：架构上 server 不参与 PUT；剧本只压 `upload-url` + `upload-complete`，是 server 视角的能力上限，不是磁盘实际写入速度上限
- **拐点检测离线**：剧本不内置自动停止，需要人或外部脚本观察决定
- **30% 拐点阈值**：初始猜测，必须用真实数据校准
- **单机限制**：本机硬件不等于生产规格，容量结论仅适用于当前硬件 fingerprint
