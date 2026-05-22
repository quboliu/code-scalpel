# 命令与工具记录

## 文档信息

- Task ID: 202605220951-space-profile-card-stuck-diagnosis
- 日期: 2026-05-22

## 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M && date +%F` | 生成诊断任务 ID 和日期 | 取得 `202605220951`、`2026-05-22` |
| 2 | `docker exec codescalpel-postgres psql ... SELECT ... FROM projects ...` | 查询目标项目基础信息和分析任务状态 | 项目存在，最新分析任务为 `success` |
| 3 | `docker exec codescalpel-postgres psql ... SELECT ... FROM project_space_items ...` | 查询 Space 文件是否已落库 | 目标项目 0 行，未生成 `profile-card.md` |
| 4 | `docker exec codescalpel-postgres psql ... SELECT ... FROM project_space_profile_groups ...` | 查询 Profile Card 聚合状态 | 状态为 `generating`，没有中英文 item id |
| 5 | `docker exec codescalpel-postgres psql ... SELECT ... FROM project_space_profile_jobs ...` | 查询 Profile Card 后台任务状态 | 中英文两条任务均为 `processing`，无错误信息 |
| 6 | `curl -sS http://localhost:3000/api/v1/projects/d90cc154-53cc-4693-809b-94d201f26af0/space/profile-card/status` | 从 API 层验证 Profile Card 状态 | 返回 `generating` |
| 7 | `curl -sS http://localhost:3000/api/v1/projects/d90cc154-53cc-4693-809b-94d201f26af0/space/profile-card?lang=zh` | 从 API 层验证中文长文档是否存在 | 返回 `found: false` |
| 8 | `curl -sS http://localhost:3000/api/v1/projects/d90cc154-53cc-4693-809b-94d201f26af0/space/tree` | 验证 Space 文件树 | 返回 `total_files: 0` |
| 9 | `docker logs --since 30m codescalpel-server | rg 'd90cc154|profile|space|c91b4259|agent'` | 查询 API/Agent 运行日志 | 看到 Profile Card 任务触发和工具步骤执行 |
| 10 | `docker exec codescalpel-postgres psql ... SELECT ... FROM agent_sessions ...` | 查询 Agent 会话状态 | 中英文卡片会话均为 `running` |
| 11 | `docker exec codescalpel-postgres psql ... SELECT ... FROM agent_steps ...` | 查询 Agent 工具步骤 | 两条会话均已完成 4 个工具步骤，未见持久化结果 |
| 12 | `docker exec codescalpel-postgres psql ... SELECT now(), ...` | 判断任务是否陈旧 | 会话和任务已超过默认 5 分钟超时预期 |
| 13 | `rg -n "profile-card|ProjectSpaceProfile|triggerProfileCard|persistProjectProfileCard" pkg internal web/app` | 定位 Profile Card 触发和持久化代码路径 | 确认持久化依赖 `persistProjectProfileCard` |
| 14 | `docker inspect codescalpel-server --format '{{range .Config.Env}}{{println .}}{{end}}' \| rg '^(DEEPSEEK|GENERATION|AGENT|OPENAI|LLM)'` | 检查生成相关容器环境变量 | 容器环境中 `DEEPSEEK_API_KEY` 为空，`DEEPSEEK_TIMEOUT=90s` |
| 15 | `docker inspect codescalpel-server --format '{{range .Config.Env}}{{println .}}{{end}}' \| rg '^(PROVIDER_|CUSTOM_LLM)'` | 检查其他 LLM provider 环境变量 | 未发现其他 provider 环境变量 |
| 16 | `rg -n "DEEPSEEK_API_KEY|DEEPSEEK_TIMEOUT|Complete\\(|New.*LLM|provider|api key|API_KEY" pkg internal cmd` | 查询 LLM provider 配置代码 | 确认 provider 注册依赖凭据配置 |
| 17 | `sed -n '850,960p' pkg/api/router.go` | 阅读 Profile Card 自动触发代码 | 确认分析成功后创建中英文生成任务 |
| 18 | `sed -n '675,825p' pkg/api/router.go` | 阅读 Agent provider 注册代码 | 确认 Agent 引擎依赖可用 provider registry |
| 19 | `sed -n '1,80p' pkg/generation/deepseek.go` | 阅读 DeepSeek client 创建逻辑 | 确认 DeepSeek client 需要有效 API key |

## 失败或异常命令

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | 查询 `project_space_items.title`、`project_space_items.display_name` | 初始按旧字段名探查 Space item | 失败，当前表没有这些列 |
| 2 | 查询 `project_space_profile_jobs.started_at`、`completed_at` | 初始按预期字段探查任务时间 | 失败，当前表没有这些列 |
| 3 | `curl -sS http://localhost:3000/api/v1/projects/.../space` | 尝试访问 Space API 根路径 | 返回 404，该路由不存在 |
| 4 | 未转义读取 `web/app/src/app/(dashboard)...` | 查看前端路由文件 | shell 将括号解析为语法，命令失败 |
| 5 | `docker exec codescalpel-server sh -c ...` | 尝试在 server 容器内读取环境 | 失败，server 镜像为 distroless，没有 `sh` |
