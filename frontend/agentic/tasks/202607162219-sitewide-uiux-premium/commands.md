# commands.md — 202607162219-sitewide-uiux-premium

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | docker ps / ls 工作区 | 确认 live 栈在跑（edge :8000）与前端结构 | 成功 |
| 2 | 读上任务 202607160213-paradigm-ui-premium 全部文档 | 继承设计语言词汇与验证方法 | 成功 |
| 3 | Playwright 审计脚本 audit-sitewide.cjs（真实登录，28 页截图 + console + select 清点） | 现状取证 | 成功：28 页 0 失败；tasks-all 429×2；select 分布 tack-models 19 / tack-llm 10 |
| 4 | 逐图 Read 审阅 14 张关键截图 | 病灶清单 | 成功，入 02 |
| 5 | grep/Read：routines-ui KpiCard、hf/EmptyState、api/cs 代理、account/page、auth domain | 根因定位（Metric 残渣 / BFF 不转发 UA/XFF） | 成功 |
| 6 | 并行派 2 个只读侦察 agent（控件落点 / UX 缺陷根因） | 设计前证据收集 | 成功：两份报告全量落点 + 根因链（429 限流桶 / BFF 不转发 UA/XFF / SCHEMA 缺分支 / market 蓝标题实为 hover 截图瞬间，撤项） |
| 7 | Edit ×30+：S1-S7 全切片实施（globals.css tokens、四胞胎 select、KpiCard→StatTile、services 三卡重做、login/register CTA+残留文案、doc 搜索框 flex 修复、CanvasPane 空态+StudioShell 接线、Space 横幅、429 三连修、SCHEMA 分支、BFF 头透传、account 重做、inline code 源头中性化、DiagramTile 常驻 footer、ui/input+select focus 软化、hooks/memory 空态分支） | 实施 | 成功 |
| 8 | python3 批量改 messages/*.json（删 login.demoHint/forgot；增 graph.schema* ×3、account.apiClient） | i18n 六语言同步 | 成功，git diff 校验无全文件重排 |
| 9 | `npx tsc --noEmit` + `npx vitest run src/__tests__` | 行为回归 | tsc 干净；638 测试 2 红：services-i18n 断言单位独立节点（设计已改 StatTile 合并文本），按新契约改子串匹配后全绿（诚实记录：设计变更导致的断言更新） |
| 10 | `npm run gate`（后台） | 质量门（涉 studio 触发 ST 冒烟） | 全绿，ST 冒烟 4/4 真实栈 |
| 11 | `docker compose up -d --build frontend` ×2 / `server` ×2 | 部署（主体→doc 修复；burst→索引） | 成功；首次 server 部署在 frontend 目录跑报 no such service，改到 backend/deployments 后成功 |
| 12 | Playwright 重截 28 页（shots-after/）+ verify-429（监控页族 8 连跳） | 症状级验收 | 27 页达标；tasks-all 剩 1×429、doc 搜索框仍塌缩 → 两条继续根治 |
| 13 | probe-schema.cjs 探测 graph schema 端点 | SCHEMA 骨架根因取证 | 首轮 404（我猜错路由，按 api client 源码纠正）；实测 5193ms/274 实体 |
| 14 | cypher-shell：SHOW INDEXES / count / 分条计时 / 建索引复测 | Neo4j 索引证据链 | 339 万 Entity 无单属性 project_id 索引；建索引后毫秒级，端到端 104ms |
| 15 | Edit：后端 burst 6→12 + EnsureIndexes 加索引；前端 doc-toolbar basis 修复 | 两条根治 | 成功，`go build`/`go vet` 干净 |
| 16 | verify-final.cjs（DOM 量测 + console 门禁 + shots-final/） | 终验 | 搜索框 254px、SCHEMA 芯片 5 枚、console 0；verify-429 复跑 8 连跳 0 报错 |
| 17 | `pwd`；限定两仓 `rg --files`；两仓 `git status --short --branch` 与 `git remote -v` | 接手提交任务，确认核心仓库、改动与 remote | 成功；后端 2 个已暂存文件，前端 40 个已修改文件与本任务目录；两仓均在 `main` 追踪 `origin/main` |
| 18 | 读取后端 `AGENTS.md`、前端 `CLAUDE.md` 与既有 `commands.md` | 核对仓库专属提交、质量门与命令记录纪律 | 成功 |
| 19 | 两仓 `git status --porcelain=v2`、diff/stat/check、最近 5 笔 log；读取本任务 01—05 与 commands | 核对 staged 状态、变更边界、task-id 与提交意图 | 成功；变更全部属于 `202607162219-sitewide-uiux-premium`，`git diff --check` 干净 |
| 20 | `apply_patch` 更新本任务交付状态并补记接手提交阶段命令 | 闭环记录 | 成功 |
| 21 | `mkdir -p ../code-scalpel/agentic/tasks/202607162219-sitewide-uiux-premium` | 为后端同 task-id 建立强制任务目录 | 成功 |
| 22 | `apply_patch` 新增后端同编号 01—05 与 `commands.md` | 补齐后端 P 级任务的风险、回滚、灰度、监控与闭环文档 | 成功 |
| 23 | 后端 `make gate` | 提交前后端质量门 | 成功；覆盖率 47.2%（门槛 45%），全部检查通过 |
| 24 | 前端 `npm run gate` | 提交前前端完整质量门，含真实栈 Studio ST smoke | 成功；143 文件 / 729 测试、build 全绿；ST 最终通过，A-MM-1 首跑缺 `source.final`、重试通过，报告 `1 flaky / 3 passed` |
| 25 | 两仓 `git fetch origin`、分叉计数、status 与 `git diff --check` | 推送前同步 remote 并检查非快进与空白错误 | 成功；两仓分叉均为 `0 0`，diff check 干净 |
| 26 | 两仓 `git add -A`、`git diff --cached --check`、status/stat/name-status | 暂存并审计完整提交边界 | 成功；后端 8 文件，前端 46 文件；两仓均无空白错误 |
| 27 | `git commit -m "feat(ui): 完成全站商业化精修" ...` | 提交本任务前端切片 | 待执行 |
| 28 | `git push origin main` | 推送前端 `main` | 待执行；最终结果见本轮交付回复 |
