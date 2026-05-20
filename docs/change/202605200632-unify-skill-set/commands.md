# 命令与工具记录

## 文档信息

- Task ID: 202605200632-unify-skill-set
- 日期: 2026-05-20

## 命令记录

| # | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | Explore agent ×2 | 探查「分析模板」与「Agent 卡组」实现 | ✅ 二者同为 `CardDeck` |
| 2 | `grep TableName / skill` 全仓 | 确认有无 skill 表 | ✅ 无 skill 表；发现 `SkillDefinition` 文件式实现 |
| 3 | `cat pkg/agent/skill.go` 等 | 读 SkillDefinition / legacy Skill | ✅ |
| 4 | `cat agent-workbench/workflows/page.tsx` | 确认 workflow 页聚合三源 | ✅ |
| 5 | `date` | 获取 task-id 时间戳 | ✅ 202605200632 |
| 6 | Explore agent（P 级现状勘察） | 八节全消费者勘察 | ✅ 见 02-current-state.md |
| 7 | `cat strategy.go / engine.go / seed_card_decks.go` | 验证内置 Strategy 与 CardDeck 重复、freeform prompt 流转 | ✅ 确认逐字重复 + freeform 不注入 prompt |
| 8 | `mkdir -p docs/change/202605200632-unify-skill-set` | 建任务目录 | ✅ |
| 9 | `git rm card_deck.go seed_card_decks.go skill.go skill_test.go` | 删除旧 CardDeck / SkillDefinition 模型与种子 | ✅ |
| 10 | `sed -i` 批量改名（`CardDeck`→`Skill` 等，后端 + 前端多文件） | 机械改名 | ✅ |
| 11 | `go build ./...` | 后端编译检查 | ✅ 通过 |
| 12 | `go vet ./...` | 后端静态检查 | ✅ 通过 |
| 13 | `go test ./pkg/agent/...` | Agent 引擎单元测试 | ✅ 通过 |
| 14 | `docker compose build frontend` | 前端镜像构建（含 `next build` 类型检查） | ✅ 通过 |
| 15 | `docker compose build server worker` | 后端镜像构建 | ✅ 通过 |
| 16 | `psql -c "SELECT ... FROM card_decks"` | 迁移前 DB 状态核对 | ✅ card_decks 6 行 |
| 17 | `docker compose up -d server worker` | 部署并触发启动迁移 | ✅ |
| 18 | `docker compose logs server \| grep migrat/seed` | 核对迁移与种子日志 | ⚠️ 首次发现 `invalid input syntax for type json` |
| 19 | 修复 `seed_skills.go`：新增 `normalizeSkillJSON` | 空 `config` 归一为 `{}` | ✅ |
| 20 | 清理 `migrate_template_to_diagramset_columns.go` 的 card_decks 残留语句 | 消除改名后的死语句噪音 | ✅ |
| 21 | `docker compose build server && up -d server` | 重建重部署 | ✅ 启动日志干净 |
| 22 | `psql -c "SELECT slug,target_type,... FROM skills"` | 核对统一表数据 | ✅ 16 技能，config 均合法 JSON |
| 23 | `curl /auth/login` | 取 demo 用户 token | ✅ |
| 24 | `curl /agent/skills` `/agent/skills/:slug` | API 列表 / 详情冒烟 | ✅ 16 技能（13 codeset + 3 document） |
| 25 | `curl /document-extraction-workflows` | 文档抽取技能端点 | ✅ 3 条，output_shape 正确 |
| 26 | `curl /skills` `/analysis-templates`（前端） | 页面与旧路由重定向 | ✅ /skills 200；旧路由跳转 /skills |
| 27 | `curl POST /projects/:id/agent/run`（strategy） | 跑 `architecture_review` | ✅ success，6 步 |
| 28 | `curl POST /projects/:id/agent/run`（freeform） | 跑 `code_explorer` | ✅ success，11 步 |
| 29 | `curl POST /documents/:id/extract` | 跑 `structure` 文档抽取 | ✅ LLM 调用成功，909 tokens |
| 30 | 修正 `handler.go` 残留「card deck」错误文案 + 过期注释 | 术语适配 | ✅ |
| 31 | 修正 `agent-workbench/skills/page.tsx` 空态文案 | 旧文案称技能仅来自 SKILL.md，与统一后多源不符 | ✅ |
| 32 | `docker compose build frontend && up -d frontend` | 重建重部署前端 | ✅ /agent-workbench/skills 200 |

## 说明

- 探查阶段以只读方式进行，未修改任何文件。
- 第 18 条为本任务唯一一次「靠日志证据定位 bug」的实例：迁移后的旧行 UPDATE 把 `config` 写成空串，
  PostgreSQL jsonb 列拒绝（SQLSTATE 22P02）。修复方式见第 19 条。
- 冒烟验证（第 27~29 条）均为症状级验证：实际触发技能执行并观察到 `success` 状态与 LLM 调用日志。
