# commands.md — Worker 架构调研与合理性评估

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | Grep `worker|Worker`（backend） | 定位 worker 相关文件分布 | 成功，1161 文件命中，确认核心在 cmd/worker、pkg/worker、pkg/queue、deployments/docker/worker-* |
| 2 | Read `backend/AGENTS.md` | 读取仓库工程纪律（系统提示要求） | 成功，确认豁免任务仍需落盘 05-delivery.md 与 commands.md |
| 3 | Bash `ls cmd/ internal/ deployments/docker/` | 枚举入口与 worker 镜像目录 | 成功，确认 cmd/worker、cmd/analyze-runner、5 个 worker-* 镜像目录 |
| 4 | Read `docs/architecture/overview.md` 全文 | 获取既有架构文档（对照用，不作为结论依据） | 成功，发现多处与现码不符（LSP 路线、embedding 归属等） |
| 5 | Agent explore ×2（Go worker 内核 / 多语言外部 worker） | 并行源码级调研，要求全部结论附文件:行号 | 成功，两份结构化报告，证据完整 |
| 6 | Grep `9091|MetricsPort`（cmd/worker/main.go） | 核实 metrics 端口是否可配（纯软部署判断依据） | 成功，确认走 `cfg.Worker.MetricsPort`，可配 |
| 7 | Read `pkg/api/render_proxy.go` | 核实渲染 sidecar 地址是否硬编码 | 成功，确认 :23-24 硬编码容器名，为纯软部署唯一代码级障碍 |
| 8 | Grep `seccomp|security_opt`（docker-compose.yml） | 核实 seccomp 施加位置 | 成功，确认为 compose `security_opt` 层，纯软部署需 systemd `SystemCallFilter=` 替代 |
| 9 | Bash `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 成功，202608082328 |
| 10 | Write `01-requirements.md` / `05-delivery.md` / `commands.md` | 落盘交付文档 | 成功 |

备注：本任务为纯只读分析，未执行任何构建、测试或写仓代码的命令；未做 git 提交（等用户确认）。
