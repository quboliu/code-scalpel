# 仓库目录地图

本文档面向新加入者和 dev-time agent，用来快速判断 Code Scalpel monorepo 与 `backend/` 子目录的职责。它不替代根 `README.md`、`CONTEXT-MAP.md`、各 context 和 `AGENTS.md`，只负责说明“东西应该放在哪里、哪些东西不要提交”。下表除特别注明外，路径均相对 `backend/`。

## 1. 第一层分区

| 路径 | 职责 | 维护注意 |
| --- | --- | --- |
| `cmd/` | Go 可执行入口，包括 server、worker、CLI、benchmark、spike 工具 | 正式入口与实验入口混在同一层；新增临时 spike 前先确认是否应放入 `cmd/spike-*` |
| `internal/` | 进程内私有实现：配置、数据库、模型、bootstrap、版本等 | 不对外提供公共包语义；跨模块复用前先确认是否应上移到 `pkg/` |
| `pkg/` | 主要业务模块和可复用包，包括 API、agent、graph、generation、storage、worker 等 | 当前是最大的产品代码区；代码重构另行处理，不在本文档展开 |
| `proto/` | protobuf / IR / map 契约 | 变更会影响分析产物、生成代码和跨语言契约，需单独评估 |
| `web/` | 独立的分析中间产物 visualizer | 正式 Next.js 产品前端位于 monorepo 根 `frontend/`，不要在这里新增产品页面 |
| `deployments/` | Compose、Docker、K8s、监控、Hocuspocus、seccomp 等运行和部署材料 | 只提交版本化配置；运行状态必须落项目 BUILD 根 |
| `ops/` | 运维辅助材料 | 只放面向运维/发布的长期脚本或配置 |
| `scripts/` | 工程脚本、迁移脚本、测试数据、性能脚本、历史脚本 | `scripts/node_modules/` 是脚本依赖缓存，不提交；新增长期脚本要有用途说明 |
| `tests/` | e2e、integration、graphtest、testutil 等测试资产 | 测试入口与约束以 `docs/engineering/testing.md` 为准 |
| `docs/` | 产品、架构、工程纪律、onboarding、release、research、面试材料 | 长期知识进入这里；一次性任务过程记录不要塞入 `docs/` |
| `agentic/` | 后端 dev-time 协作档案、任务记录与工作流 | canonical issue/triage/domain 配置位于 monorepo 根 `docs/agents/`；旧 conventions 仅为兼容指针 |
| `.agents/` | 本仓库本地 dev-time agent 资产，如 Codex/Claude/OpenCode 可同步的 skills、subagents、hooks | 服务于开发本仓库的人和 agent，不是产品运行时资产 |
| `.claude/` / `.opencode/` | 具体工具的 dev-time 私有投射目录 | 由工具或 sync 流程维护；不要手工把产品 skill 放进去 |
| `.github/` | GitHub Actions 与仓库托管配置 | CI/coverage 改动需按测试文档执行 |
| `skills/` | **产品内置 skill 注册表**，server 启动时 seed 到数据库并暴露给最终用户 | 这是产品运行资产，不是 Codex/Claude 等 dev-time agent 使用的 skill 目录 |
| `example/` | 可演示或测试用样例输入、输出 | 可保留小型、可复现样例；大体积临时样本应放本地参考目录 |
| `memory/` | 项目记忆/沉淀材料 | 只放长期有复用价值的记忆材料 |
| `reference/` / `_reference/` | 本地参考资料、外部项目对照、设计参考 | 不由仓库长期负责；不要把大体积参考资料纳入版本库 |
| `runs/` | 性能、实验、ab-test 等运行输出 | 本地生成物，不提交 |

## 2. 容易混淆的命名边界

### 2.1 `skills/` vs `.agents/skills/` vs `.claude/skills/`

| 路径 | 服务对象 | 是否产品运行时读取 |
| --- | --- | --- |
| `skills/` | Code Scalpel 最终用户，通过产品 Web `/skills` 使用 | 是 |
| `.agents/skills/` | 本仓库开发期 agent 共享资产 | 否 |
| `.claude/skills/`、`.opencode/skills/` | 特定工具的 dev-time skill 投射目录 | 否 |

新增产品内置 skill 才进入 `skills/`。新增帮助 Codex / Claude / OpenCode 开发本仓库的 skill，必须进入对应 dev-time 路径，不得污染 `skills/`。

### 2.2 `docs/` vs `agentic/tasks/`

| 路径 | 放什么 | 不放什么 |
| --- | --- | --- |
| `docs/` | 长期有效的产品、架构、工程和使用文档 | 某一次任务的过程性命令记录 |
| `agentic/tasks/<task-id>/` | 单个任务的需求、现状、设计、验证、交付闭环 | 长期入口文档、用户手册、ADR |

如果一次任务产出了长期规则，先写在 `agentic/tasks/<task-id>/` 完成闭环，再把稳定结论提炼到 `docs/` 或 `AGENTS.md`。

### 2.3 `scripts/` vs `ops/` vs `deployments/`

| 路径 | 典型内容 |
| --- | --- |
| `scripts/` | 本地开发、测试、迁移、检查、一次性辅助脚本 |
| `ops/` | 运维操作材料、发布或维护侧辅助内容 |
| `deployments/` | 能直接影响服务启动、部署、监控的配置 |

会改变服务拓扑、端口、卷、镜像、生产配置的内容优先放 `deployments/`，并按高风险改动流程处理。

## 3. 不应提交的内容

以下内容应留在本地或外部存储，不应进入版本库：

- `.env`、`.env.*`、`.api_key`、`.api_key.*` 等真实密钥和本地配置。
- `node_modules/`、`.next/`、`tsconfig.tsbuildinfo` 等前端/Node 构建产物；本机需要兼容路径时，只能解析到项目 BUILD 根。
- 任何仓库内 `data/`、`deployments/.data*`、本地 secret、数据库、监控状态或容器可写 bind。
- `runs/`、`playwright-report/`、`test-results/`、临时日志、截图、console dump；这些本机产物写到项目 BUILD 根。
- `reference/`、`_reference/` 下的大体积外部资料，除非后续明确转为项目正式样例或文档。
- 工具私有缓存，例如 `.pytest_cache/`、`.antigravitycli/`、`.opencode/node_modules/`。

可提交的配置模板使用 `*.example` 结尾，例如 `.env.example`。模板只能放占位值，不能放真实密钥。

## 4. 新文件放置规则

| 你要新增的是 | 推荐位置 |
| --- | --- |
| 用户可见后端功能代码 | `pkg/`、`internal/`，按现有模块边界选择 |
| 用户可见前端功能代码 | monorepo 根 `frontend/src/`，按其局部规则选择 |
| 新命令入口 | `cmd/<name>/` |
| 长期架构决策 | `docs/adr/` |
| 长期工程纪律 | `docs/engineering/` 或 `AGENTS.md` 主索引 |
| 新人导读 | `docs/onboarding/` |
| 用户指南 | `docs/guides/` |
| 发布说明 | `docs/release/` |
| 某次任务闭环材料 | `agentic/tasks/<task-id>/` |
| 产品内置 skill | `skills/<slug>/SKILL.md` |
| dev-time agent skill | `.agents/skills/<slug>/SKILL.md`，再按 sync 流程投射 |
| 本地实验、构建、测试或运行输出 | 项目 BUILD 根，不提交、不回写 Aranya |

## 5. 归档规则

`agentic/tasks/` 是任务历史，不是日常入口。当顶层任务目录超过 200 个时：

1. 保留 `agentic/tasks/202603100322-_template/`。
2. 保留近期任务和仍被活文档引用的任务。
3. 将旧且无外部引用的任务移动到 `agentic/tasks/_archive/YYYY-MM/<task-id>/`。
4. 归档只移动目录，不重写任务正文。
5. 归档操作需记录在对应任务的 `commands.md` 和 commit message 中。

归档后若需要恢复某个任务，直接把目录从 `_archive/YYYY-MM/` 移回 `agentic/tasks/`，并保持原 task-id 不变。
