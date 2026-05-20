# 部署与验证

## 文档信息

- Task ID: 202605200632-unify-skill-set
- 任务分级: P 级（数据库结构变更 + 公共接口变更）
- 日期: 2026-05-20

---

## 一、构建与编译检查

| 项目 | 命令 | 结果 |
| --- | --- | --- |
| 后端编译 | `go build ./...` | ✅ 通过 |
| 后端静态检查 | `go vet ./...` | ✅ 通过 |
| Agent 引擎单测 | `go test ./pkg/agent/...` | ✅ 通过 |
| 前端镜像构建 | `docker compose build frontend`（含 `next build` 全量类型检查） | ✅ 通过 |
| 后端镜像构建 | `docker compose build server worker` | ✅ 通过 |

说明：

- 前端 `next build` 会对整个 App Router 工程做 TypeScript 类型检查，所有改名后的页面
  （`/skills`、`agent-workbench/*`、`codesets/[id]/agent/*`、`codesets/[id]/qa`）均通过。
- `engine_recovery_test.go` 的 `newTestDB` 已补 `skills` 表 DDL 并种入测试技能行，
  原先依赖 `card_decks` 的会话恢复用例恢复绿色。

---

## 二、数据库迁移验证

### 迁移前状态

```text
psql> SELECT tablename FROM pg_tables WHERE tablename IN ('card_decks','skills');
 card_decks        -- 仅有旧表
psql> SELECT count(*) FROM card_decks;  -- 6 行
```

### 迁移执行（服务启动时自动触发）

`MigrateCardDeckToSkill` 启动日志（幂等）：

```text
ALTER TABLE IF EXISTS card_decks RENAME TO skills
ALTER TABLE skills RENAME COLUMN synthesis_prompt TO prompt
ALTER TABLE agent_sessions RENAME COLUMN card_deck_id TO skill_id
ALTER INDEX IF EXISTS idx_card_decks_slug       RENAME TO idx_skills_slug
ALTER INDEX IF EXISTS idx_card_decks_category   RENAME TO idx_skills_category
ALTER INDEX IF EXISTS idx_card_decks_visibility RENAME TO idx_skills_visibility
ALTER INDEX IF EXISTS idx_card_decks_status     RENAME TO idx_skills_status
ALTER INDEX IF EXISTS idx_agent_sessions_card_deck_id RENAME TO idx_agent_sessions_skill_id
INFO MigrateCardDeckToSkill: card_decks → skills (idempotent)
```

第二次、第三次重启日志同样输出 `(idempotent)`，无报错 —— 幂等性验证通过。

### 迁移后数据核对

```text
psql> SELECT slug,target_type,execution_mode,category,config::text FROM skills;
（共 16 行）
 codeset / freeform : architecture_analyst code_explorer doc_generator draw_agent
                      impact_assessor onboarding_guide security_auditor   （7，SKILL.md 源）
 codeset / strategy : architecture_review change_impact onboarding paper
                      performance_audit security_scan                     （6，Go 内置源）
 document / freeform: format reasoning structure                          （3，文档抽取源）
```

- 全部 16 行 `config` 列均为合法 JSON（`{}` 或含 `output_shape` 的对象）。
- 6 个原 `card_decks` 行被原地改名保留，`synthesis_prompt` 数据已迁入 `prompt` 列。

---

## 三、发现并修复的缺陷（靠日志证据定位）

### 缺陷：系统技能刷新失败 `invalid input syntax for type json (SQLSTATE 22P02)`

- **症状**（首次部署日志）：6 个 strategy 内置技能 `Failed to refresh system skill`。
- **证据定位**：日志字段 `error: invalid input syntax for type json` 直接指出是 jsonb 列写入非法值。
- **根因**：`builtinSkills()` 的 strategy 技能未设置 `Config`，Go 零值为 `""`；
  `upsertSystemSkill` 的 UPDATE map 显式写 `config = ''`，PostgreSQL jsonb 列拒绝空串。
  INSERT 路径因 GORM `default:'{}'` 标签生效而幸存，仅 UPDATE 路径暴露。
- **修复**：新增 `normalizeSkillJSON`，在 upsert 前用 `json.Valid` 校验
  `config / allowed_tools / steps`，非法值归一为 `{}` / `[]`。
- **复验**：重建重部署后，启动日志无任何 `Failed to refresh / seed` 告警；
  `skills` 表 16 行 `config` 全部合法。

### 附带清理：`migrate_template_to_diagramset_columns.go`

改名后该旧迁移中 4 条 `card_decks` 语句永久失效（表已不存在、列迁移早已完成），
每次启动输出 `relation "card_decks" does not exist` 噪音。已确认其无业务必要后删除，
启动日志恢复干净。

---

## 四、接口冒烟验证（症状级）

demo 用户 `admin@codescalpel.local` 登录取 token 后执行：

| 接口 | 验证点 | 结果 |
| --- | --- | --- |
| `GET /agent/skills` | 统一技能列表 | ✅ 16 条（codeset 13 + document 3；freeform 10 + strategy 6） |
| `GET /agent/skills/architecture_review` | 单技能详情 | ✅ 返回 6 个 steps、execution_mode=strategy |
| `GET /document-extraction-workflows` | 文档抽取技能读 `skills` 表 | ✅ 3 条，`output_shape` 来自 `config` 正确 |

---

## 五、技能执行冒烟验证（症状级）

针对样例项目 `gin (default sample)` 实际触发执行，观察终态：

| 技能 | 类型 | 终态 | 步数 | 说明 |
| --- | --- | --- | --- | --- |
| `architecture_review` | strategy | `success` | 6 | 6 个工具步骤 + 汇总，`RunSkill` strategy 分支正常 |
| `code_explorer` | freeform | `success` | 11 | 自主式 agent 循环，`RunSkill` freeform 分支注入角色 prompt 正常 |
| `structure` | document 抽取 | LLM 调用成功 | — | `doc-extraction LLM call success`，deepseek-v4-flash，909 completion tokens |

`RunSkill` 统一入口同时覆盖 strategy / freeform / document 三类执行路径，均产出 `success`。

---

## 六、前端页面验证

| 路由 | 验证点 | 结果 |
| --- | --- | --- |
| `/skills` | 新「SKILL集」卡片页 | ✅ HTTP 200 |
| `/analysis-templates` | 旧路由永久重定向 | ✅ 经 `NEXT_REDIRECT` 跳转至 `/skills` |

说明：`/analysis-templates` 为服务端 `redirect('/skills')`。因 `(dashboard)` 布局先行流式输出，
Next.js 将其降级为 RSC 流内的客户端重定向（`NEXT_REDIRECT` 负载），浏览器侧仍会自动跳转，
旧书签不失效。

---

## 七、未覆盖项与说明

- **技能 CRUD UI 操作未做浏览器点击验证**：`/skills` 页面为只读卡片展示，
  增删改走 Agent 工作台，本次以 API 层 + 构建期类型检查覆盖，未做端到端 UI 点击。
- **生产数据规模未验证**：迁移在样例库（card_decks 6 行）上验证。
  生产库行数更大但 `RENAME TABLE / RENAME COLUMN` 为元数据操作，与行数无关，风险极低。

---

## 八、验证结论

- 构建、静态检查、单元测试、镜像构建：全部通过。
- 数据库迁移：幂等、无损、可重复，迁移后数据核对一致。
- 接口与执行：strategy / freeform / document 三类路径均症状级验证通过。
- 前端：新页面可访问，旧路由重定向生效。
- 结论：**代码已就绪，症状级验证通过，可发布。**
