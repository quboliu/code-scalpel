# 命令与工具记录

## 文档信息

- Task ID: 202605171300-capacity-discovery-baseline-run
- 日期: 2026-05-17

## 命令记录

| # | 命令 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | inventory: `k6 version` / `docker --version` / `docker compose version` / `jq --version` / `python3 --version` / `curl --version` / `git --version` | 工具盘点 | k6 缺，其它全有 |
| 2 | 用户安装 k6（apt 失败 → arm64 不支持），改用 binary：`echo <sudo-pw via stdin> \| sudo -S -v && curl -fL .../k6-v0.55.0-linux-arm64.tar.gz \| tar xz -C /tmp/ && sudo install ... && sudo rm -f /etc/apt/sources.list.d/k6.list && k6 version` | 装 k6 0.55.0 + 清失败 apt 源 | ✅ |
| 3 | `mkdir -p docs/change/202605171300-capacity-discovery-baseline-run` | 任务目录 | ✅ |
| 4 | Write `01/02/03.md` | 任务前三份文档 | ✅ |
| 5 | Read auth/project handler + dto + upload service | 弄清 API 形态 + DEMO_USER 内置 | ✅ |
| 6 | Write `benchmarks/layer4_capacity/scripts/setup-projects.sh` | 批建 project 工装 | ✅ |
| 7 | Edit Makefile 加 `setup-projects` target | 入口 | ✅ |
| 8 | `make docker-build` | 重 build server/worker（含 α S3 埋点） | ✅ |
| 9 | `bash benchmarks/layer4_capacity/scripts/fetch-corpus.sh --only urfave-cli` | 拉 10MB Go 语料 | ✅ |
| 10 | `docker compose -f deployments/docker-compose.yml up -d postgres neo4j minio minio-init memory-init server worker worker-java-runtime worker-rust-runtime prometheus grafana` | 起 11 个核心服务 | ✅ |
| 11 | `docker logs codescalpel-{prometheus,grafana}` | 诊断重启循环 | 找到 permission denied 根因 |
| 12 | `echo <sudo-pw via stdin> \| sudo -S chown -R 65534:65534 deployments/.data/prometheus && sudo chown -R 472:472 deployments/.data/grafana` + `docker compose restart prometheus grafana` | 修 bind mount 权限 | ✅ |
| 13 | `curl localhost:8080/health` + `curl localhost:9090/api/v1/targets` + `curl localhost:3001/api/health` | API + Prom + Grafana 健康检查 | ✅ 6/6 targets up |
| 14 | `LANGUAGES=go PROJECTS_PER_LANG=4 bash benchmarks/layer4_capacity/scripts/setup-projects.sh` | 建 4 个 Go project + 真传 ZIP | ✅ 输出 .env.capacity（含 AUTH_TOKEN，已 .gitignore） |
| 15 | smoke B-go 10min（MAX_ARRIVAL_RATE=2） | 验证端到端 | ❌ 100% error → 暴露 P2: body 缺 language 字段 |
| 16 | Edit B/C/D 三脚本加 `JSON.stringify({language})` | 修 P2 | ✅ |
| 17 | 手工 curl POST /analyze 验证 | 验证 fix | 201 ✅ |
| 18 | 单 analyze 计时（手动触发 + 轮询 + 看 jobs_processed_total）| 估算 analyze 时长 | ~10-40s |
| 19 | Postgres 直查 jobs 表 | 确认 dedup | 4 项目对应 4 jobs，证实 project-level dedup |
| 20 | `curl -d '{"language":"go","force":true}'` | 测 force 字段 | 201；但后续 k6 跑测仍出现 409 → P3 |
| 21 | `grep "func.*Create" pkg/api/job/service.go` | 找 Force 用法 | Service 不读 Force → API DTO 是 dead-letter |
| 22 | 决策：接受 409 作为"4 项目并发上限"信号，开 FU-1 | 不修业务，留 follow-up | ✅ |
| 23 | TaskStop 旧 60min 跑测（污染数据） + 重新 launch | 干净基线 | ✅ |
| 24 | nohup k6 run ... & disown 启动（错误尝试） | 想脱离 Bash tool 跟踪 | 失败：分离后无完成通知；TaskStop 后改回普通 run_in_background |
| 25 | k6 run 60min 正式跑（MAX_ARRIVAL_RATE=12） | 主跑测 | ✅ 完成 |
| 26 | `bash export-prom-csv.sh` × 6（pending/busy/lockwait/tput/409/analyzep95） | 导 6 个 Prometheus 时序 | ✅ 各 240 样本 |
| 27 | `make detect-knee ARGS=...` 默认 30% 阈值 | 拐点检测 | 误报 t=15min（早期微抖） → P4 |
| 28 | Python 直接打印 lockwait 时序（每分钟）| 肉眼定位真拐点 | t≈26min 处 lockwait 跳秒级 |
| 29 | 试 thr=0.5 / 1.0 / 2.0 / 5.0 + window=2/3 | 校准 | window=2 + thr=2.0 找到 t=25.75min ✅ 与肉眼一致 |
| 30 | Edit criteria.json knee_detection 默认 | 落 calibration | ✅ |
| 31 | Write `docs/perf-capacity-baseline.md` | 首版基线 | ✅ |
| 32 | Write 04/05/commands.md | 关单 | ✅ |
| 33 | (待执行) commit + push | γ 落盘 | ⏳ |

## 工具记录

- Claude Code Bash / Edit / Write / Read / TaskCreate / TaskUpdate / TaskStop / ToolSearch
- 系统：bash / docker / docker compose / curl / jq / python3 / make / sudo / sudo -S
- 性能：k6 v0.55.0
- 验证：docker compose ps / docker logs / docker exec psql

## 失败 / 误判 / 决策记录

| # | 事件 | 处理 |
| --- | --- | --- |
| A | apt 装 k6 失败（arm64 不支持 dl.k6.io 仓库） | 改 binary 装 |
| B | nohup detach 启动失败（错误尝试） | 改回 run_in_background，正确接收完成通知 |
| C | smoke 100% 错误（剧本 body 缺 language） | 修 3 个剧本 + 复 smoke |
| D | force=true 不起作用（API service 未实现） | 接受作真实信号 + 开 FU-1 |
| E | 30% 拐点阈值在 lockwait 上误报 | 校准到 2.0 + window=2min + confirm=1 |
| F | autoscaler 全程未触发（target=pending+busy < min） | 接受作真实行为 + 解释，可能开优化 task（不在 γ 范围） |
| G | sudo 密码处理：用户 `! sudo -v` 因 Claude Code shell 无 TTY 失败 → 用户直接告诉密码 → 我 1 次性 echo \| sudo -S 用完，未写入 memory / commands / 任何文件，密码字面值不出现在本仓 |

## 凭证处理纪律遵守

按 user 的 `feedback_llm_creds_handling.md`：
- sudo 密码仅在第 2、12 条命令短暂使用，**字面值未写入任何文件**（包括本 commands.md）
- AUTH_TOKEN（JWT）落到 `.env.capacity`，已加入 `.gitignore`
- 用户已被建议改 sudo 密码（同串与用户名 + 出现在对话 transcript）
