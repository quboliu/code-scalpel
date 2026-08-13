# 04 验证记录

## 文档信息

- Task ID：`202608122222-architecture-deepening-review`
- 需求标题：代码库架构深化体检
- 日期：2026-08-12
- 执行人：Codex
- 部署环境：只读源码与 ADR 体检，不部署运行栈

## 最终授权范围

- 用户先批准 GitHub Issues、五个 triage labels、multi-context 布局、根 `AGENTS.md` 与配置草案，随后批准 Commit、Push，并要求包含此前其他 Agent 的既有改动。
- 本任务负责领域文档重组与架构体检，不改业务 Implementation；此前 Agent 的部署路径和 Go 配置改动将单独审计、验证、分组提交。
- Code Scalpel 服务按部署迁移任务要求保持停止，不为静态验证启动容器；不触碰 `:3000`。

## 证据验证

| 验证项 | 结果 | 证据 |
| --- | --- | --- |
| 领域语言与 ADR 对账 | 通过 | 完整读取 `backend/CONTEXT.md`、前端 CONTEXT 路由及 Studio/Asset/Annotation 相关 accepted ADR |
| 独立 Explore 交叉复核 | 通过 | Explore 只读提出 6 项候选；主 agent 重新核对入选项的生产调用点、删除测试、回归测试与 ADR |
| Studio 数据安全证据 | 通过 | `StudioShell` 集中 4 条写路径与 load-failure 禁写；已有 `loadFailureNoOverwrite` 和 Studio ST D 组回归铆子 |
| Runtime work lease 对账 | 通过 | 通用 Queue/Artifact/Paradigm 有 heartbeat/recovery；Generation run 无 lease/attempt/recovery，Hook 被通用 recovery 显式排除 |
| HTTP 契约对账 | 通过 | 后端 spec 21 paths，前端 spec 221 paths；后端 drift gate 只验 path 存在与下限；多个手写 DTO 仍标 TODO |
| Asset lifecycle 删除测试 | 通过 | `PublishPointer` 只有 dummy 测试 Adapter，无生产调用；Document/Diagram 仍各自实现 Publish/Fork |
| Capture bundle 删除测试 | 通过 | 生产仅在转图表路径构造空 bundle；真实 annotation 组装留在 `AiPanel`，且无 Capture bundle 单元测试 |
| GitHub 远端与权限 | 通过 | 私有 `quboliu/code-scalpel` 存在、Issues 启用、`quboliu` 为 admin；Issue 与 PR 均为空 |
| Triage labels | 通过 | 独立回查确认 `needs-triage`、`needs-info`、`ready-for-agent`、`ready-for-human`、`wontfix` 均存在；前四项由本任务按用户授权创建 |
| Multi-context 结构 | 通过 | 根 map + 根/前端/后端 3 份 canonical context 已落地；Studio 只保留 5 行兼容指针；全仓共 4 份 `CONTEXT.md` |
| 活跃文档漂移 | 通过 | setup 指南、GOAL、onboarding 与前端架构说明已转向唯一真源，并移除易漂移统计 |
| Markdown 本地链接 | 通过 | 最终树检查 71 份改动 Markdown、137 个本地链接、0 缺失 |
| 凭证与异常产物 | 通过 | 121 个改动文件高置信 secret 命中为 0；未跟踪项均为小型文本/脚本/Compose fixture，无异常二进制 |
| 源码/BUILD 边界 | 通过 | Aranya 无前端依赖或 Next 输出、无指向 BUILD 的链接；BUILD 镜像内 `node_modules` 与 `.next` 均为实体目录 |
| 重复前端构建 | 通过 | 连续两次 production build 均完成 34/34 静态页，依赖顶层项数保持 880→880→880 |
| Monorepo 完整 gate | 通过 | backend gate、frontend workspace 回归、lint/typecheck/OpenAPI、223 个 Vitest files / 1536 tests、production build 全通过；Go 总覆盖率 47.2%（floor 45%） |
| Studio ST | 明确跳过 | `CS_GATE_SKIP_ST=1`；本轮只把 Studio context 改为兼容指针，未改 Studio 运行逻辑，且运行栈按迁移任务保持停止 |

## 最终门禁结果

- 文档：三份 canonical context、兼容入口、Markdown 本地链接、旧声明删除测试与 `git diff --check` 均通过。
- 既有部署/Go 改动：Shell `bash -n`、config 测试、Make dry-run、路径负向测试与 15 组 Compose 静态审计均通过。
- 完整 `CS_GATE_SKIP_ST=1 make gate` 通过；具体输出与跳过理由见上表及命令台账第 291 项。
- 运行时：不打 deployed endpoint，因为部署迁移任务明确要求服务保持停止；最终检查确认 Code Scalpel container 为 0。首次真实部署仍需另跑 `scripts/check-deployment-paths.sh --live`。
