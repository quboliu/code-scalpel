# 命令与工具记录

## 文档信息

- Task ID: 202605171200-capacity-discovery-scripts
- 日期: 2026-05-17

## 命令记录

| 序号 | 命令 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | `mkdir -p docs/change/202605171200-capacity-discovery-scripts benchmarks/layer4_capacity/{scripts,config}` | 建任务目录 + Layer 4 骨架 | ✅ |
| 2 | Read `benchmarks/layer2_load/scripts/mixed_workload.js` + `config/slo.json` | 学习 v1 k6 风格 | ✅ 沿用 Trend/Rate/Counter + handleSummary 风格 |
| 3 | Write 01/02/03 设计文档 | 任务前三份 | ✅ |
| 4 | Write `config/corpus.json` + `config/criteria.json` | 5 仓库语料 + 4 准则阈值 | ✅ |
| 5 | Write `scripts/fetch-corpus.sh` + `chmod +x` | 语料下载 | ✅ |
| 6 | `bash -n scripts/fetch-corpus.sh` + `python3 -m json.tool < config/*.json` | bash + JSON 校验 | ✅ |
| 7 | Write 4 个 k6 脚本（capacity_a/b/c/d） | 剧本实施 | ✅ |
| 8 | `node --check` 4 个 k6 脚本 | JS 语法校验（k6 未装 fallback） | ✅ 全通过 |
| 9 | Write `scripts/detect-knee.py` + `chmod +x` | 滑窗 + 二阶差分拐点检测 | ✅ |
| 10 | `python3 -m py_compile detect-knee.py` + `--help` | 编译 + smoke | ✅ |
| 11 | Read `Makefile`（结构 + tail） | 找追加位置 | ✅ |
| 12 | Edit `Makefile` 追加 6 个 capacity-* targets | 入口 | ✅ |
| 13 | `make -n capacity-A/B/C/D fetch-corpus detect-knee` | 目标枚举校验 | ✅ 全可枚举 |
| 14 | Write `benchmarks/layer4_capacity/README.md` | 用户文档 | ✅ |
| 15 | `ls + bash -n + node --check + py_compile + json.tool + go build` 综合 | 静态校验大套餐 | ✅ 全通过 |
| 16 | `grep "__pycache__" .gitignore` → 不存在 | 检查 ignore | 缺失 |
| 17 | Edit `.gitignore` 加 `__pycache__/` / `*.pyc` / `.cache/corpus/` | 防副产物入库 | ✅ |
| 18 | `rm -rf benchmarks/layer4_capacity/scripts/__pycache__` | 清理 py_compile 副产物 | ✅ |
| 19 | Write 04/05/commands.md | 关单 | ✅ |

## 工具记录

- Claude Code Edit / Write / Read / Bash / TaskUpdate
- 系统工具：`bash` / `node` / `python3` / `make` / `git` / `chmod`
- 静态校验：`bash -n` / `node --check` / `python3 -m py_compile` / `python3 -m json.tool` / `make -n`
- 编译保险：`go build ./...`

## 失败 / 决策记录

| 序号 | 事件 | 处理 |
| --- | --- | --- |
| A | 本机无 `k6` 工具 | 降级用 `node --check`（足以查语法错误，运行时语义留 γ） |
| B | python 编译产生 `__pycache__/` 副产物 | 加 .gitignore + 删除已生成的目录 |
| C | k6 剧本依赖预创建的 PROJECT_IDS | 不在本任务自动化，README 明确说明手工准备方式，γ 阶段考虑加 setup-projects.sh |
| D | 剧本 A 不能真正测 MinIO PUT（presigned URL 直传绕过 server） | 设计上接受，README 显式标注"剧本 A 测的是 server 视角的能力上限，不是磁盘写入吞吐" |
| E | 拐点检测不直连 Prometheus | 避免 pip 依赖，采用"外部 curl 出 CSV + 离线脚本"的两步走 |
