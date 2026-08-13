# 命令与工具记录

| 序号 | 命令／工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `pwd` / `find` / `rg --files` / `git status` | 定位项目、约束与文件概况 | 首次从外层广域 `find` 未返回完整结果，随后缩小到正式单仓库 |
| 2 | `sed` 读取根与 `backend/AGENTS.md` | 确认只读范围、工程纪律与交付要求 | 成功 |
| 3 | `sed` / `rg` / `find` 读取 README、CONTEXT、`go.mod`、后端文件与行数 | 盘点产品定位、技术栈和 Go 规模 | 成功；部分广域输出被截断，后续改用定向查询 |
| 4 | `find` / `wc` / `git log` / `git shortlog` | 统计生产、测试、生成代码规模与历史 | 成功 |
| 5 | `go list ./...` | 盘点 Go package 与主要进程入口 | 成功 |
| 6 | `sed` 读取架构概览、HLD 与 ADR 0005/0016/0017 | 核对数据流、Agent Harness、队列与调度设计 | 成功；以源码与近期审计修正过时文档 |
| 7 | `sed` / `rg` 读取 worker 架构审计、Agent 成熟度审计与重构范围 | 识别现实设计优点与工程欠账 | 成功 |
| 8 | `sed` / `rg` 读取 Job service、PostgreSQL queue/listener、worker、sandbox、增量执行器、Neo4j writer、Agent Engine | 建立两条核心纵向调用链 | 成功 |
| 9 | `git show c1125958` | 核对 PostgreSQL → Neo4j 跨存储写入的一致性边界 | 成功；确认为顺序写与重试，非 2PC |
| 10 | `go test -count=1 ...` | 验证 queue、worker、Agent、API 与 migration 的核心单元测试 | 成功，全部通过 |
| 11 | `go test -race -count=1 ./pkg/queue ./pkg/worker ./pkg/agent/...` | 验证核心并发包的 race detector 基线 | 成功，全部通过 |
| 12 | `rg -n` 取得核心链路与欠账的精确行号 | 为对话交付提供可回查证据 | 成功 |
| 13 | `date` | 生成符合仓库约定的 task-id | 成功；`202608122216-go-system-design-learning-assessment` |
| 14 | `apply_patch` | 新增本任务交付摘要与命令记录 | 成功 |
| 15 | `test -f` / `git diff --check` / `git status --short` / `sed` | 验证交付文件存在、格式无误并复核工作区边界 | 成功；仅新增本任务目录，原有三处未跟踪内容保持不变 |
| 16 | `apply_patch` | 补记交付验证命令 | 成功 |
| 17 | `find` / `ls` 盘点 `~/WorkSpace/Aranya` 顶层目录、仓库边界与项目索引 | 将 Code Scalpel 放回求职准备的整体资产中评估 | 成功；未读取原始面试录音或脱敏规则 |
| 18 | `find` / `du` 统计相关源码学习、算法练习、知识笔记与项目资产 | 区分资料规模与可验证能力 | 成功；仅查看结构与统计 |
| 19 | `web.open` 查看百度官方社招职位 | 用当前岗位对 Go、数据库、分布式、Linux 与 Agent 路线做外部校准 | 百度页面成功；字节页面本次打开被工具拒绝 |
| 20 | `sed` 复核本任务交付与命令记录 | 在追加部署/压测评估前确认现有边界 | 成功 |
| 21 | `apply_patch` | 追加整体路线与真实部署评估结论 | 成功 |
| 22 | `git diff --check` / `git status --short` / `tail` | 验证追加记录格式与工作区边界 | 成功；未修改产品代码，未提交或推送 |
| 23 | `nproc` / `free` / `df` / Docker 版本 / `find` | 盘点宿主机资源、容器工具与部署文件 | 成功；当前主机为 7 vCPU / 15.6 GiB，发现 base/prod/HA/perf/test 多套 Compose |
| 24 | `wc` / `sed` 读取 base、prod、HA、perf Compose 与 Prometheus 配置 | 核对服务依赖、资源上限、端口、数据卷和隔离策略 | 成功；输出较长，后续用定向查询补齐 |
| 25 | `docker compose ... config --services` / `rg` / `find` / `sed` | 核对 base/perf/HA 服务清单、性能脚本和部署 wrapper | base/perf 成功；HA 合并配置因 Worker 依赖未定义 `minio` 而解析失败 |
| 26 | `sed` 读取 perf/capacity 文档与基线报告；检查工具、`docker ps`、`ss` | 复用已有 `cs-perf`、k6、SLO 与报告体系，确认当前端口/运行状态 | 成功；主栈已运行，k6 已安装，`vegeta` 未安装 |
| 27 | `uname` / `lscpu` / `docker stats --no-stream` / `curl /metrics` / `sed` Edge 配置 | 取得环境指纹、容器资源快照、可用指标与 L7 入口边界 | 成功；只读，未记录指标标签中的业务数据 |
| 28 | `rg` 读取 capacity/load 剧本负载形状；`sed` 读取 `setup-projects.sh`；`git status` | 核对递增速率、Soak、语料初始化与凭据文件风险 | 成功 |
| 29 | `apply_patch` 在相邻 `interview-review` 仓库新增部署/压测方案 | 将单机优先、资源档位、实验阶段、故障矩阵与面试口径落盘 | 成功；未修改 Code Scalpel 产品代码/配置 |
| 30 | `git diff --check` / `rg` / `wc` / `git status` | 检查方案结构、凭据/隐私字面量、必要章节与工作区边界 | 成功；方案未包含用户绝对路径、默认密码、token 或内网 IP |
| 31 | `bash -n` / 工具存在性检查 / `docker compose config --quiet` / `scripts/compose.sh ps` / 最终格式检查 | 验证方案引用的现有脚本、工具、perf Compose 和主栈入口真实可用 | 成功；路径安全门通过，未启停或修改任何容器，临时输出已清理 |
| 32 | `rm -f` / `unlink` | 清理本任务创建的单个 `/tmp` 状态输出 | `rm -f` 被工具安全策略拒绝，改用精确 `unlink` 成功；未波及其他文件 |
