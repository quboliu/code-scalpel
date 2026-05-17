# 方案设计

## 文档信息

- Task ID: 202605171300-capacity-discovery-baseline-run
- 日期: 2026-05-17

## §3.1 总体执行流程

```text
0. 工具盘点（已完成，见 02-current-state §2.1）
1. 重 build server / worker 镜像（含 α 改动）  ← make docker-build
2. 起 docker-compose（make docker-up-all）
3. 健康检查（API / Prometheus / Grafana / MinIO / Neo4j）
4. 拉语料（make fetch-corpus）
5. 跑 setup-projects.sh → 输出 .env.capacity（含 AUTH_TOKEN + PROJECT_IDS_*）
6. 4 剧本 smoke 各 5 分钟（缩短 stages）
7. 真跑：B-go / B-java / B-rust / C；A 暂跳；D 视时间
8. 从 Prometheus 出 CSV → detect-knee.py
9. 填 docs/perf-capacity-baseline.md 首版
10. 阈值校准（若需要）
11. 写关单文档 + commit + push
```

## §3.2 剧本 A 设计缺陷的处理

按 02-current-state §2.4 决策：**γ 阶段跳过剧本 A 跑测**，在 baseline.md 中显式标注"Scenario A 因设计缺陷待重设计，未跑"，并立刻开 follow-up 任务 `202605171XYZ-capacity-a-redesign` 接续。

理由：
- 修复需要让 k6 真正 PUT ZIP 到 MinIO，涉及二进制流处理、URL 解析（presigned URL 不能直接相对路径）、本机磁盘水位监控等
- 不修也能完成 γ 的核心目标——回答"并发分析上限"（B/C）
- 拆任务能让每个 PR 聚焦

## §3.3 setup-projects.sh 设计

### 目的

批建测试 project + 真传 ZIP 到 MinIO，让剧本 B/C/D 可用。

### 输入

- env：`API_URL`（默认 `http://localhost:8080`）/ `EMAIL` / `PASSWORD` / `DISPLAY_NAME` / `PROJECTS_PER_LANG`（默认 4）
- 语料 ZIP：默认用 `${CORPUS_DIR}/urfave-cli.zip`（小，几 MB），所有 project 共用，避免磁盘暴涨

### 流程

```text
1. 注册 user（已存在则忽略）
2. 登录拿 AUTH_TOKEN
3. 对 go / java / rust 三个语言：
   for i in 1..PROJECTS_PER_LANG:
     POST /projects {name: "cap-<lang>-<i>", source_type: zip_upload, language: <lang>}
     → 拿 project_id
     POST /projects/<id>/upload-url → 拿 upload_url + object_key
     PUT upload_url <urfave-cli.zip>
     POST /projects/<id>/upload-complete {object_key}
     记录 project_id 到对应语言数组
4. 输出 .env.capacity:
   export API_URL=...
   export AUTH_TOKEN=...
   export PROJECT_IDS_GO=uuid1,uuid2,...
   export PROJECT_IDS_JAVA=uuid1,...
   export PROJECT_IDS_RUST=uuid1,...
   export PROJECT_IDS=$PROJECT_IDS_GO,$PROJECT_IDS_JAVA,$PROJECT_IDS_RUST
```

### 容错

- 注册返回 409 / 已存在 → 走登录
- 创建 project 失败 → 输出错误 + 退出
- 上传 PUT 失败 → 重试 1 次再退出
- 任一步骤失败 → 退出码非 0，不输出 .env.capacity 半成品

### 实现风格

纯 bash + curl + jq，约 150 行。`set -euo pipefail`，按步骤打 stderr 日志。

## §3.4 Smoke run（缩短版）设计

不改原剧本，**用 k6 stage 覆盖**机制把每个剧本的 stages 压缩成 5 分钟：

```bash
# B 剧本 smoke：1/min × 3min → 2/min × 2min
k6 run --stage 3m:1 --stage 2m:2 benchmarks/layer4_capacity/scripts/capacity_b_concurrency.js
```

但 k6 `--stage` 覆盖会替换 scripts 内 options.stages，可能干扰 scenarios 设计。**更稳的做法**：写一个 `smoke-driver.sh` 用 `K6_SMOKE=1` 环境变量传给脚本，脚本内部根据该变量缩短 stages。

为了不让 β 脚本变复杂，本 γ 直接**手工拼装短版调用命令**记录到 `commands.md`，不改剧本：

```bash
k6 run \
  --env API_URL=... \
  --env AUTH_TOKEN=... \
  --env PROJECT_IDS_GO=... \
  --env MAX_ARRIVAL_RATE=2 \
  benchmarks/layer4_capacity/scripts/capacity_b_concurrency.js
```

`MAX_ARRIVAL_RATE` 已是 β 设计的可选 env，把它从默认 12 改成 2，剧本只跑 2 档 × 5 min = 10 min。可接受作为 smoke。

## §3.5 正式跑测设计

| 剧本 | 时长 | env override | 目的 |
| --- | --- | --- | --- |
| B-go | 60 min（MAX_ARRIVAL_RATE=12，12 档 × 5 min） | LANGUAGE=go | 取 Go C_max |
| B-java | 30 min（MAX_ARRIVAL_RATE=6） | LANGUAGE=java | 取 Java C_max（worker max 2，到 6 已饱和） |
| B-rust | 30 min（MAX_ARRIVAL_RATE=6） | LANGUAGE=rust | 取 Rust C_max |
| C | 60 min（MAX_ARRIVAL_RATE=24） | — | 多语言混合上限 |
| D | 12h | SOAK_TARGET_VUS=ceil(C_max_go * 0.7) | 稳定性；**γ 可选**，时间不够留 follow-up |

合计活跃跑测 ≈ 3 小时（不含 D）。

## §3.6 CSV 导出设计

每个剧本跑完后立刻导出 4 列 CSV：`timestamp_s,pending_jobs,advisory_lock_wait_p95,s3_op_p95`。

`scripts/export-prom-csv.sh`（**γ 期新增**）：

```bash
#!/usr/bin/env bash
set -euo pipefail
LANG="${1:?usage: export-prom-csv.sh <language> <out-csv> <start_ts> <end_ts>}"
OUT="${2}"
START="${3}"
END="${4}"
STEP=15

prom() {
  curl -s "http://localhost:9090/api/v1/query_range" \
    --data-urlencode "query=$1" --data-urlencode "start=$START" \
    --data-urlencode "end=$END" --data-urlencode "step=$STEP" \
    | jq -r '.data.result[0].values[]? | [.[0], .[1]] | @csv'
}

# 简化：分 3 次抓，单独保存，最后用 join 合并；γ 内可手工执行不必脚本化
```

简化方案：γ 内每个剧本只导一份 CSV（主导准则那一列），用 `make detect-knee ARGS="--input X --primary-col pending_jobs"` 走默认参数。

## §3.7 拐点校准设计

跑完 B-go 后：
1. 用默认 30% 阈值跑 detect-knee
2. 人工对照 Grafana 趋势图，判断算出的拐点位置是否合理
3. 若误报（曲线还在平稳期就报拐点）→ 调高（如 0.5 / 1.0）
4. 若漏报（曲线明显起飞但没报）→ 调低（如 0.15 / 0.10）
5. 用调后值重跑 B-java / B-rust / C
6. 把最终阈值写回 `criteria.json`，单独 commit

## §3.8 变更清单（γ 范围）

| 文件 | 类型 |
| --- | --- |
| `benchmarks/layer4_capacity/scripts/setup-projects.sh` | 新增 |
| `docs/perf-capacity-baseline.md` | 新增 |
| `benchmarks/layer4_capacity/config/criteria.json` | 可能修改（阈值校准） |
| `docs/change/202605171300-.../{01..05,commands}.md` | 新增 |
| 数个 `.csv` / `.json` 跑测原始数据 | **不入库**（.gitignore 加 `*.csv` 排除 / 或仅留摘要） |

## §3.9 不可入库内容

- 跑测原始 CSV（行数多、价值有限）
- 跑测 raw log（k6 stdout）
- Prometheus snapshot
- 真实测试用户密码

baseline.md 只放摘要数据 + 图表截图引用（如果生成）。

## §3.10 兼容性 / 回滚

- setup-projects.sh 纯加法，独立可调用
- 若阈值校准修 criteria.json，是配置调整不破坏
- baseline.md 纯文档
- 所有跑测产生的 DB / MinIO / Neo4j 数据可通过 `docker compose down -v` 一键清理

## §3.11 验证方案

| 验证项 | 方法 |
| --- | --- |
| docker compose 全 healthy | `docker compose ps` |
| α 三面板有数据 | PromQL 直查非零 |
| setup-projects.sh 产出正确 | `.env.capacity` 中所有 UUID 在 `GET /projects` 中能列出 |
| 剧本 smoke 跑通 | k6 退出码 / handleSummary 输出有合理 metric |
| 拐点脚本算出结果 | JSON 输出 |

详见 04-verification.md。
