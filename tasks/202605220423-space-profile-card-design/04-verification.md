# 验证记录

## 文档信息

- Task ID: 202605220423-space-profile-card-design
- 日期: 2026-05-22

## 验证范围

本任务已从设计进入实施，验证范围更新为：

1. 后端 Space 模型、API、路由、AutoMigrate 装配是否可编译。
2. Agent Workbench 是否通过系统 skill 暴露 `project_profile_card` 能力。
3. 分析完成后自动触发中英文 profile-card 生成的触发链路是否可编译。
4. 前端 Space 页面、Overview profile-card 展示和 API 类型是否通过生产构建。
5. 记录当前无法进行症状级验证的原因和剩余风险。

## 已执行验证

| 验证项 | 结果 | 说明 |
| --- | --- | --- |
| 查看项目详情导航 | 通过 | 确认现有 Overview、Graph、Files、QA、Agent、Profile，无 Space |
| 查看 Overview 页面 | 通过 | 确认当前 Overview 以状态卡片、快速入口和 job 时间线为主 |
| 查看 Files 服务 | 通过 | 确认当前 Files 是源码 ZIP 只读浏览器 |
| 查看 Workspace 服务 | 通过 | 确认当前 workspace 只处理 diagram-set binding |
| 查看 Markdown 渲染组件 | 通过 | 确认 `MarkdownView` 已支持 graphviz/dot fenced block |
| 查看 Agent Workbench 与 Skill | 通过 | 确认 Workbench 从 `/agent/skills` 读取统一 skills 表能力 |
| 检查交付目录文件 | 通过 | 6 个 Markdown 文档均已生成 |
| `git diff --check` | 通过 | 未发现空白错误 |
| `git status --short` | 通过 | 仅有本任务目录未跟踪 |
| Claude CLI 评审 | 未完成 | 三次调用均返回或最终表现为 `API Error: 529 Overloaded`，按用户要求放弃 |
| Gemini CLI 评审 | 通过 | 完成只读架构评审，关键反馈已采纳 |
| 独立 agent 评审 | 通过 | 完成只读架构评审，关键反馈已采纳 |
| 设计修订检查 | 通过 | 双语文件、workflow 变量、输出格式、profile group、outbox、安全与观测已修订 |
| 最终 `rg` 残留检查 | 通过 | 旧关键词只出现在“已修正问题说明”中，不再作为当前方案 |
| 最终 `git diff --check` | 通过 | 未发现空白错误 |
| 最终 `git status --short` | 通过 | 仅有本任务文档修改 |
| `/usr/local/go/bin/gofmt` | 通过 | 对本次新增/修改 Go 文件执行格式化 |
| `/usr/local/go/bin/go test ./pkg/api/space ./pkg/agent ./pkg/api ./internal/bootstrap ./internal/models` | 未通过 | `pkg/agent` 既有测试 SQLite 表结构缺少 `skills.project_id`，导致测试初始化失败；本次代码已另行用 compile-only 覆盖 |
| `/usr/local/go/bin/go test ./pkg/agent -run '^$'` | 通过 | Agent 包编译通过，不运行既有失败测试 |
| `/usr/local/go/bin/go test ./pkg/api/space ./pkg/api ./internal/bootstrap ./internal/models -run '^$'` | 通过 | Space API、API 路由、bootstrap、models 编译通过 |
| `/usr/local/go/bin/go test ./... -run '^$'` | 通过 | 全仓库 Go 包 compile-only 通过 |
| `npm ci` | 通过 | 安装前端依赖；提示既有依赖审计风险 28 个 |
| `npm run build` | 通过 | Next.js 生产构建通过，包含 `/codesets/[id]/space` 路由 |

## 未执行项

- 未执行真实数据库迁移演练；当前仅通过 GORM AutoMigrate 装配编译验证。
- 未执行真实浏览器症状级验证；需要可登录环境、后端 API、数据库、Neo4j、LLM provider 和已完成分析任务共同可用。
- 未执行真实 LLM 生成验证；本次验证确认触发、skill 注册、会话完成后落盘链路可编译，未消耗真实模型调用。
- 未执行完整 `go test ./pkg/agent`，原因是既有测试库 schema 与当前 `Skill` 模型不一致，失败点不是本次 Space 改动引入的编译错误。

## 后续必须补充的症状级验证

1. 创建或重新分析一个项目，确认 `project_space_profile_jobs` 产生中英文幂等任务。
2. 等待 `project_profile_card` 两个 Agent session 成功，确认 Space 出现 `profile-card.md` 和 `profile-card.en.md`。
3. 打开 Overview，确认默认展示对应语言的 profile-card 内容。
4. 打开 `/codesets/:id/space`，确认 Markdown、CSV、Graphviz、SVG 预览可用，Markdown/CSV 可编辑保存。
5. 打开 `/agent-workbench/workflows`，确认 `project_profile_card` 作为系统能力可见。
6. 以非 owner 用户访问公开项目，确认只读权限和 private Space 文件不可见。

## 验证结论

本次实现已通过 Go compile-only 全仓库检查和前端生产构建。由于未连接真实数据库、Neo4j、LLM provider 和浏览器会话进行端到端症状级验证，发布结论为“代码已就绪，等待集成环境症状级验证”，不建议直接无灰度发布。
