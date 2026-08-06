# 04 部署与验证

Task ID: 202605311117-doc-template-relation

> 按切片 S-1..S-9 增量记录。每片含：实施者、改动、构建/测试、组长 review 结论。

## S-1 DB + 模型加列（写作范式存储 + 绑定字段）

- **实施**: codex（fast + gpt-5.5 + xhigh）；**review**: Claude（组长）。
- **改动**（实际 git diff 核对）：
  - `internal/models/doc_creation.go` · `DocumentTemplateVersion`：新增 `SchemaVersion int`（`gorm:"not null;default:0"`，旧行落 0 = 兼容哨兵）、`ParadigmJSON string`（`gorm:"type:jsonb;not null;default:'{}'"`）。
  - `internal/models/document.go` · `Document`：新增 `BoundTemplateVersionID *uuid.UUID`（`gorm:"type:uuid;index"`，可空 0..1）。
  - `cmd/server/main.go`：确认 `Document`/`DocumentTemplate`/`DocumentTemplateVersion` 均在 AutoMigrate 列表（line 141-143），GORM 自动加列，无需手写 migration。
- **构建验证**：
  - codex 沙盒内 `GOCACHE=/tmp/codex-gocache go build ./...` exit 0。
  - **组长独立复验**：`PATH=/usr/local/go/bin:$PATH go build ./...` → `BUILD_EXIT=0`（未盲信 codex）。
- **组长 review 结论**：
  - 字段/tag/default/json 名全部符合 03-design §6.2；两对易混字段（`schema_version`≠`version_no`、`bound`≠`revision` 历史）注释清晰。
  - 纠正：codex 擅自另起 task 目录 `202605311129-...-s1`，违反 task-id 一致性——已删除，S-1 归入本任务切片。
  - **PASS**。未做 API/前端/seed/校验器（属 S-2+），符合切片边界。
- **遗留**：DB 真实迁移（AutoMigrate 加列）与 endpoint 冒烟待后续切片在 deployed 环境验证（遵守"真实数据非模拟"纪律）。

## S-2 ParadigmDoc typed struct + 校验 + 归一化器

- **实施**: codex（fast + gpt-5.5 + xhigh）；**review**: Claude。
- **改动**：新建 `pkg/paradigm/`（types.go / json.go / normalize.go / validate.go / paradigm_test.go，约 1100 行）。
  - `ParadigmDoc` 及各子结构按 03-design §6.2 schema_version=1 形状；每层带 `Extensions ExtensionFields(map[string]json.RawMessage)` 做**未知字段保留**；私有 `*Set` 标志区分"字段缺失"vs"显式零值"。
  - `Normalize(schemaVersion, paradigmJSON, bodyMarkdown)`：v0→markdown ATX 标题投影为 outline；v1→解析+填默认；**未知版本 fail-closed 报错**。
  - `Validate`：错误含字段路径。
  - 自定义 Marshal/Unmarshal（`type alias` 防递归；known 字段覆盖、unknown 保留）。
- **构建/测试**：
  - 组长**独立复验**：`go test ./pkg/paradigm/... -v` → 5/5 PASS；`go vet` 干净；`go build ./...` exit 0。
- **组长 review 结论**（读 types.go/json.go/normalize.go 核对，非仅看测试绿）：
  - 未知字段 round-trip 逻辑正确（decode 收集 known set 外的 key；marshal 先铺 extensions 再 known 覆盖）。
  - 未来 schema 版本 fail-closed 是对 agent 契约更安全的选择。
  - markdown 标题解析正确跳过代码围栏、处理 ATX 边界。
  - **PASS**。未接 API/前端（属 S-3+），符合切片边界；codex 本次未乱建 task 目录。
- **遗留**：归一化器尚未被 API 调用（S-3 接入）。

## S-3 模板 API 接入写作范式

- **实施**: codex（fast + gpt-5.5 + xhigh）；**review**: Claude。
- **改动**：`pkg/api/documenttemplate/{dto,service,handler,service_test}.go`（+228/-22）。
  - DTO：Create/CreateVersion 请求加 `paradigm`(可选)+`schema_version`(可选)，去掉 `body_markdown` 的 required；VersionResponse 加 `paradigm`(归一化)+`schema_version`，`diagram_slots` 标 deprecated。
  - service：`prepareParadigmForWrite` —— 有 paradigm 走 v1（Normalize+Validate，存归一化 JSON），无则 legacy v0（body_markdown 非空、paradigm_json={}）；`hasParadigm` 处理 `null`。响应 `toVersionResponse` 对 legacy/v1 统一 Normalize 返回。
  - handler：6 个 handler 传播 `toTemplateResponse` 新增的 error 返回（机械）。
  - 新增测试：`TestCreateWithParadigmReturnsNormalizedParadigm`、`TestCreateLegacyBodyMarkdownReturnsV0Paradigm`；service_test 内联建表 SQL 加 schema_version/paradigm_json 列。
- **构建/测试**：组长独立复验 `go build` exit 0；`go test ./pkg/api/documenttemplate/...` ok（含两新测试 PASS）。
- **组长 review 结论**：入库存归一化 JSON（canonical）选择合理；schema_version 一致性校验到位。**PASS**。
- **遗留（follow-up，非阻塞）**：`toTemplateResponse` 若某 version 行 Normalize 失败（如 DB 里出现未支持 schema_version）会使 List/Get 整个 500——当前可接受（fail-closed，写入侧受控）；后续可考虑降级跳过。

## S-4 文章↔模板绑定 API + 漂移 + 反查

- **实施**: codex（fast + gpt-5.5 + xhigh）；**review**: Claude。
- **改动**：`doccollection/{dto,handler,service,service_test}.go` + `documenttemplate/{dto,handler,service,service_test}.go`（+702/-12）。
  - `PUT /documents/:id/template`：绑定/解绑（null 清空），绑定前校验 version 可见。
  - `GET /documents/:id/template`：返回归一化 paradigm + 漂移（`is_outdated = bound != default`）+ latest_version。
  - `POST /documents/:id/template/upgrade`：置 bound = template.default_version_id；**不动 revision、不改正文**。
  - `GET /document-templates/:id/documents`：反查绑定文档（join version 集合，限 `created_by=owner_id=userID` 自己文档，带 is_outdated + total）。
  - 单测覆盖：绑定/查回 is_outdated=false、default 前移后 is_outdated=true、解绑、升级、反查列表。
- **构建/测试**：组长独立复验 `go build` exit 0；`go test ./pkg/api/doccollection/... ./pkg/api/documenttemplate/...` 双 ok。
- **组长 review 结论**（读 service 核对）：绑定/历史严格分离（升级不碰 revision）；漂移判定正确；反查"仅自己文档"是合理隐私默认。**PASS**。
- **里程碑**：AFK 后端批次 S-1..S-4 完成。下一片 S-5（蒸馏）为 HITL，需组长设计蒸馏 prompt + 用户确认后再交 codex。

## S-5 写作范式蒸馏后端

- **实施**: codex（管线）+ Claude（蒸馏 prompt 定稿 + review 修正）。
- **改动**：新增 `doccreation/distill.go`+`distill_test.go`；`dto/handler/service.go`+`router.go`（接 WithLLM）；`seed_skills.go` 加 `doc_paradigm_distiller` skill。
  - `POST /document-templates/distill`：读 1..N 源文章 attachments(structure/format/reasoning)+正文摘要 → LLM(组长定稿 prompt) → ParadigmDoc JSON → Normalize+Validate → 产候选版本。
  - **三条铁律组长逐条核验通过**：① 源文章 bound **零写入**（全程只读源）；② target 路径只 `version_no+1`、**不碰 default_version_id**，无 target 才新建 private 模板设默认；③ 非法 LLM JSON 在事务**前**校验失败即 return，**不建任何版本**。
  - LLM 不可用/失败/空 → 明确报错，**不 stub 假范式**（蒸馏是高价值显式动作）。sample_context 写溯源（source_document_ids/goal/model/time）。
- **组长 review 修正**：codex 把蒸馏 prompt 硬编码进 distill.go 且不读 DB skill（与 RunExtraction 读 skill.Prompt 不一致、双源漂移）。已改为 `resolveParadigmDistillerPrompt`：优先 DB `doc_paradigm_distiller`.Prompt（单一真源、可后台编辑），const 作 fallback。
- **构建/测试**：组长独立复验 `go build` exit 0；`go test ./pkg/api/doccreation/...` ok；三条铁律测试 force `-count=1` 全 PASS。
- **里程碑**：蒸馏闭环（后端）完成。S-6（doc_creation_agent 消费 agent_meta）为最后一片后端。

## S-6 doc_creation_agent 消费写作范式 agent_meta

- **实施**: codex（fast + gpt-5.5 + xhigh）；**review**: Claude。
- **改动**：`agent_runner.go`（+131）、`service.go`（binding fallback + finder/record 补 paradigm 字段）、`dto.go`、新增 `agent_request_test.go`。
  - **核心**：`buildParadigmGuidance` 把范式渲染成人话指导，**前置拼进 `input["goal"]`**（避开"freeform 引擎只读 goal"的坑——塞结构字段无效）。仅 create/rewrite/append/replace_section 注入，replace_range 不注入（守住"只输出选区"约束）。
  - **审计点落实**：指导块开头即"不要把指导/方法论写进正文；旧 body_markdown 只作弱结构参考"。
  - **绑定驱动创作**：`prepareDocAgentRequest` plan 无模板时回落到 `doc.BoundTemplateVersionID`。
  - 结构字段 `document_template` 也带上 schema_version+paradigm（未来/调试用）。
- **构建/测试**：组长独立复验 `go build ./...` exit 0；`go test ./pkg/api/doccreation/... ./pkg/paradigm/...` 全 ok；新测试 `TestDocAgentInputInjectsParadigmGuidanceIntoGoal`（断言 goal 字符串含指导片段）+ `TestPrepareDocAgentRequestUsesBoundTemplateWhenPlanHasNoTemplate` force PASS。
- **组长 review 结论**：goal 注入正确（非结构字段坑）、审计点到位、binding fallback 正确。**PASS**。
- **里程碑：后端 S-1..S-6 全部完成。** 剩 S-7/S-8/S-9 前端（双视图 IA + 蒸馏工作室 UI），属 UX 重头，待与用户对齐方向后实施。

## 部署与真实环境冒烟（隔离 stack，遵守"真实数据非模拟"纪律）

- **隔离环境**：`deployments/docker-compose.doctmpl-verify.yml`（project `doctmpl-verify`，容器名 `doctmpl-*`，端口 5733/9300/9301/8480/3400，数据 `.data-doctmpl`，镜像 `:doctmpl`）——与主栈 `codescalpel-*` 和 `cody-*` 完全隔离，规避固定 container_name + 相对 .data bind mount 的 wipe 风险。极简栈（postgres+minio+server+frontend，砍 neo4j/redis/decompiler）。
- **server 镜像**从本 worktree 构建（带 S-1..S-6）；frontend 暂从 `:cody` retag（前端 S-7+ 未做，此处只验后端 + 老前端回归）。
- **迁移**：fresh DB 上 AutoMigrate 跑通无锁死；列真实落库——`document_template_versions.schema_version`(bigint default 0)/`paradigm_json`(jsonb)、`documents.bound_template_version_id`(uuid+index)。
- **真实 API 冒烟**（打 deployed endpoint http://192.168.67.3:8480，真实登录 token）：
  - 列模板：2 个 legacy seed（schema_version=0）经真实 API 读出完整 6 键归一化 paradigm ✅（S-2+S-3 端到端）。
  - 建带 paradigm 模板 → schema_version=1、guidance 保留、use_when 归一化 ✅；非法 paradigm（priority 含未知轴）→ HTTP 400 ✅（S-2 校验经 API 生效）。
  - 绑定：建文档→PUT 绑定 200→GET 绑定 bound=true/is_outdated=false/版本名正确→反查列表 1 篇 ✅（S-4）。
  - **蒸馏（真 DeepSeek 调用）**：无 target→新建 private 模板、version_no=1/schema_version=1、真实 LLM 产出范式 guidance、sample_context 溯源齐全（source=distill/source_document_ids/model/distilled_at）✅；**铁律**：源文档绑定保持「测试写作范式A」未被改动 ✅（S-5）。
- **健康**：server /health 200、frontend 200。
- **结论**：后端 S-1..S-6 在真实隔离环境端到端验证通过。前端 S-7+ 完成后将 rebuild frontend 镜像进同一隔离栈做新功能浏览器测试。

## S-7 前端「Document 知识库」双视图 + 模板视图 + 蒸馏工作室

- **实施**: codex；**review/把关**: Claude。
- **改动**：`lib/api.ts`（ParadigmDoc 类型、版本带 paradigm/schema_version、create/createVersion 支持 paradigm、listBoundDocuments、getTemplateBinding/setTemplateBinding/upgradeTemplateBinding、docCreation.distill）；`document-templates/page.tsx`（1174 行，重构为顶部 Tabs 双视图：模板视图=范式四轴+agent_meta+版本+绑定反查+蒸馏工作室；文章视图=文档列表+绑定徽章+跳详情）。codex 发现蒸馏响应版本字段实为 `template_version`，前端已归一化。
- **构建/部署**：组长独立复验 `tsc --noEmit` exit 0；`next build` 通过；镜像 `code-scalpel:doctmpl` 部署进隔离栈 HTTP 200，登录页 headless 截图正常。
- **未决**：认证后双视图 UI 渲染/交互验证——本环境持久 chromium CDP 被沙盒信号杀，留待与用户联合浏览器测试（http://192.168.67.3:3400）。

## S-8R 丢弃 documenttemplate 模块 + paradigm 端点迁入 doc-creation（后端）

- **实施**: codex（fast + gpt-5.5 + xhigh）；**review**: Claude。背景见 03-design 修订 R2 + 决策 4。
- **删除**：`pkg/api/documenttemplate/` 整包（4 文件）+ router.go 注册（import/service/handler/register）；空目录已清。
- **新增** `pkg/api/doccreation/paradigm.go`(+dto/handler/test)：`GET/POST /doc-creation/paradigms`、`GET /paradigms/:id`、`GET /paradigms/:id/documents`(反查迁移)、`POST /paradigms/:id/versions`、`POST /paradigms/:id/default-version`、`POST /paradigms/:id/archive`。手工建范式/精修走 `prepareParadigmForWrite`(迁移自 S-3)→Normalize+Validate；读取统一归一化返回。
- **distill 迁路径**：`/document-templates/distill` → `/doc-creation/distill`。
- **保留不动**：models、doccollection 绑定端点、distill/agent_meta 核心逻辑。
- **构建/测试**：组长独立复验 `go build ./...` exit 0、全仓无 documenttemplate 残留引用；`go test doccreation/doccollection/paradigm` 全 ok；新测试 `TestManualParadigmLifecycleAndBoundDocuments` force PASS。
- **组长 review 结论**：方案2 手工建范式经 Validate；端点齐全；删除干净。**PASS**。

## S-9R 前端：/doc-collections 双视图 + 模板视图迁入 + 删旧页

- **实施**: codex；**review**: Claude。背景见 03-design R2。
- **改动**：`lib/api.ts`（删 api.documentTemplates/`/document-templates` 方法，新增 `api.docCreation.paradigms.*`，distill 改打 `/doc-creation/distill`，保留绑定方法）；`doc-collections/page.tsx`（顶部 Tabs 双视图，文章视图保留全部既有功能 + 卡片绑定范式入口：懒加载绑定状态/范式列表，可绑定/解绑/升级）；新增 `components/doc-collection/ParadigmWorkspace.tsx`（模板视图迁移：四轴+agent_meta+版本设默认+绑定反查+蒸馏工作室+手工建/精修范式）；删 `document-templates/page.tsx` + top-navbar 入口；`.dockerignore` 补 `.data-doctmpl`。
- **构建**：组长独立复验 `tsc --noEmit` exit 0；frontend 镜像 Docker 内 `next build` ✓ Compiled successfully（路由有 /doc-collections、无 /document-templates）；server 镜像（S-8R）重建。
- **真实环境验证**（隔离栈 rebuild 双镜像 + recreate）：
  - `GET /doc-creation/paradigms` 返回 4 个范式（含 default_version.paradigm 归一化数据），真实持久数据 ✅。
  - 旧 `GET /document-templates` → 404；旧前端页 `/document-templates` → 404 ✅（模块彻底移除）。
  - `/doc-collections` → 200。
- **未决**：认证后双视图 UI 渲染/交互——沙盒持久 chromium CDP 被杀无法自动截图，**留待与用户联合浏览器测试**（http://192.168.67.3:3400/doc-collections）。

## S-10R 范式对话回合端点（蒸馏/精修/agent自选文档 三态）

- **实施**: codex；**review**: Claude。prompt（精修/选材）由 Claude 定稿。背景见 03-design R3。
- **改动**：重构 `distill.go`（抽出源读取/LLM 调用/候选 Normalize+Validate）；新增 `ParadigmTurn` + `refineParadigmTurn` + `autoSelectParadigmTurn` + `filterAutoSelectedDocuments` + `listParadigmAutoSelectDocuments`；新增 `docParadigmRefinerPrompt`/`docParadigmAutoSelectPrompt` 常量；dto/handler 加 `POST /doc-creation/paradigm-turn`。
- **三态**：有源→蒸馏；无源+有 current_paradigm→精修；无源+auto/无范式→两段式 agent 自选文档（选材 LLM→蒸馏）。回合**只返候选、不写库、不改绑定**；落库由前端采纳后调 paradigms.create/createVersion。
- **auto-select 安全**（组长重点核）：选中 id 必须**目录内 + findReadableDocument 可读**双重校验，防 LLM 幻觉/越权；去重；selected_sources 回填 reason/title。
- **构建/测试**：组长独立复验 `go build` exit 0；4 新测试（源蒸馏/精修/auto-select 两段式/非法JSON）+ 既有 distill 测试 force PASS。
- **组长 review 结论**：三态路由清晰、auto-select 过滤安全、候选-only 铁律保持。**PASS**。

## S-11R 前端范式画廊 + 工作台（对标 /workbench/doc，替换被驳回的表单）

- **实施**: codex；**UI 设计**: Claude(R3)；**review**: Claude。
- **改动**：重写 `ParadigmWorkspace.tsx`——范式画廊(卡片) + 工作台(顶栏:范式名/版本切换设默认/绑定文档抽屉 + 左画布:分节预览/轻量就地编辑/AI候选采纳丢弃 + 右对话:消息流+composer+@文档托盘搜索勾选Markdown预览)；删旧 DistillStudio/ParadigmEditorDialog。`lib/api.ts` 加 `paradigmTurn`。
- **三态发送**：勾文档→source_document_ids；没勾→mode:auto(agent 自选)；左画布非空→带 current_paradigm 精修。候选落左画布候选条→采纳→create/createVersion 落库。
- **构建**：组长独立复验 `tsc --noEmit` exit 0；`next build` ✓（/doc-collections 27.1kB）。
- **契约缺口（follow-up）**：无"改已有范式名"端点，已有范式名工作台内只读；新建可 inline 编辑。
- **未决**：新交互的浏览器验收——待 rebuild server(S-10R paradigm-turn)+frontend 镜像部署后与用户联合测。

## S-10R/S-11R 部署 + agent 自选文档真实冒烟
- 隔离栈 rebuild server(S-10R)+frontend(S-11R) 并 recreate。
- **paradigm-turn auto-select 真 DeepSeek 验证**：`{message:"帮我蒸馏技术设计文档写作范式，你自己挑文章", mode:"auto"}` → agent 自选 4 篇真实技术对比文档（Raft/VR、PG/MySQL 日志/锁/索引，选材精准带理由）→ 产候选范式(guidance+agent_meta)；assistant_text 含"未写库/未改绑定"。**v1 agent 自选文档能力端到端通过**。
- 新交互 UI（画廊+工作台）浏览器验收：待与用户联合测（http://192.168.67.3:3400/doc-collections 模板视图）。

## S-12R 范式 Markdown 工作台 — 部署 + headless 端到端验证

### 诊断前置（白验证纠偏）
先用 `diagnose` 修掉「模板视图浏览文档只看到 1 个未命名文档」：根因是隔离前端栈 `NEXT_PUBLIC_API_URL` 未作 build arg 烤进镜像 → 浏览器实际打 main 栈 :8080（详 commands.md diagnose 段 + ADR 0009 补遗 + memory）。修复后建立了可用的 headless 验证回路（puppeteer-core + /usr/bin/chromium + 注入 token + 抓 network/截图），后续 UI 验证不再只 curl 后端。

### 后端 markdown 契约（真 DeepSeek）
- `paradigm-turn mode=auto`：`{message:"我想要一套用于写技术对比类文章的范式，请你自行从我的文档里挑选合适的样本来蒸馏"}` → agent 自选 **6 篇**真实技术对比文档（Raft/VR、PG/MySQL 日志/锁/索引、io_uring/epoll、HTTP）→ `candidate_markdown` 2612 字，**固定 schema 标题齐全**（## 总纲/## 谋篇布局/## 格式规范/## 论证范式 全部命中）；assistant_text="已自动选择 6 篇文档并蒸馏出候选范式，未写库或修改源文档绑定"。三铁律（只读源/不写库/不改绑定）保持。
- 自检：codex 跑 `go build/vet/test ./pkg/api/doccreation` + `corepack pnpm build` 全过；组长 review 了 distill.go 契约、paradigm.go 落库 BodyMarkdown、agent_runner.go:223 范式 markdown 注入 goal。

### 前端 headless 端到端（puppeteer，截图存 /tmp/diag-tray/e2e-*.png）
- 注入 token 后落 `/doc-collections`（不再跳 login，build-arg 修复在 headless 复现确认）。
- 模板视图 → 卡片画廊（4 份范式，卡片含 name/visibility/摘要(取自 body_markdown)/版本数/绑定数）。
- 点卡片进**工作台**：`hasRailTitle/hasBrowseDocs/hasSaveBadge/hasBackToGallery` 全 true，`editableCount=2`（DocCanvas markdown 编辑器）；左画布渲染固定 schema markdown（# 范式名 / 总纲 / 谋篇布局 / 格式规范 / 论证范式 / 提纲 / Agent 元信息）；顶栏 = 名称切换 + 已保存 + v1 默认 + 设默认 + 绑定文档 1 + 保存后设默认 + 保存 + AI 开关 + 返回画廊；右栏 = 范式蒸馏对话（空态"用对话蒸馏或精修写作范式"）。**无表单**。
- 点「浏览文档」@托盘：**11 篇真实文章**（绑定测试文档、Transformer、Raft/VR、PG/MySQL×3、io_uring、HTTP、分布式、云原生、BERT/GPT），带搜索/勾选/预览。浏览文档 bug 彻底修复并 UI 可见。
- 「新草稿」徽章歧义已消除：现为状态徽章 已保存/未保存/保存中。

### 待用户浏览器复验
http://192.168.67.3:3400/doc-collections 模板视图：画廊→进范式→Markdown 工作台（Live/Source/Reading）→蒸馏对话（@源文章 / 自动选材）→候选 markdown 行内 diff 采纳。

## S-14R 文档 AI 摘要后端（组长亲自实施，红线密集不经 codex）

- **背景**：R5 修订；ADR 0010。摘要作 attachments 第四项 AI 衍生物，后台异步双触发，降级兜底。
- **为何组长亲写**：动到文档**保存路径**，codex 一旦把后台 goroutine 用错请求 ctx / clobber attachments / 让 LLM 失败连累保存事务，爆炸半径是全平台文档存不下（P 级后果）。红线代码不经 codex 之手。
- **改动**：
  - 新建 `pkg/api/doccreation/summary.go`：`refreshDocumentSummaryAsync`（`context.Background()`+60s 超时 / `recover` / in-flight `sync.Map` 去重 / LLM nil 不起 goroutine）；`documentSummaryHash`（复用 `sha256Hex`）；`documentSummaryFresh`（缺失或哈希不符=需重生成）；`documentDisplaySummary`（AI 优先、降级 `documentCatalogueSummary`）；`mergeSummaryAttachments`（纯函数，只覆写 summary 两键保其余键）；`writeDocumentSummary`；`resolveDocSummarizerPrompt`（DB skill `doc_summarizer` 优先 + const fallback，对齐 distill 范式）。
  - `service.go`：CreateDocument / UpdateDocument / GetDocument 三处 post-commit 调 `maybeRefreshDocumentSummary`（同步快检 fresh 才不 spawn）。
  - `dto.go` + `source_documents.go`：`SourceDocumentResponse` 增 `updated_at`；`Summary` 改 `documentDisplaySummary`（AI 优先降级首段）。
  - `web/app/src/lib/api.ts`：`SourceDocumentItem` 增 `updated_at`（配合 S-15R）。
- **红线核验**（组长自检）：① 后台 goroutine 用 `context.Background()`+超时，绝不复用请求 ctx；② 保存先返回、LLM 失败仅 log 不写脏不连累事务；③ `mergeSummaryAttachments` 保留 structure/format/reasoning（有单测）；④ 哈希门控只在 markdown 变化/缺失时打 LLM（有单测）；⑤ in-flight 去重防并发重复生成。
- **构建/测试**：`go build ./...` exit 0；`go vet ./pkg/api/doccreation/...` exit 0；`go test ./pkg/api/doccreation/ -count=1` ok（含 `summary_test.go`：`TestDocumentSummaryFreshGate` / `TestMergeSummaryAttachmentsPreservesOtherKeys` / `TestMergeSummaryAttachmentsHandlesCorruptInput` / `TestDocumentDisplaySummaryFallback` 全 PASS）。
- **遗留**：真实 DeepSeek 端到端（保存触发→后台生成→预览见 AI 摘要）+ 隔离栈冒烟，待 S-16R 与 S-15R 前端一并验证（遵守"真实数据非模拟"纪律）。可选 follow-up：seed `doc_summarizer` skill 进 DB（当前走 const fallback 已可用）。

## S-15R 前端选源居中模态（codex 实施中，组长加强 review）

- 派 codex（workspace-write 沙盒，后台 job b4s5gd94c）按 `.codex-s15-brief.md` 重写 `ParadigmDocumentTray` → `SourceDocumentPickerDialog`（居中 Dialog + 搜索/标签筛选/排序 + 左列表有界滚动 + 右全文懒取预览 + 属性栏含已绑定范式 + 底部显式确认栏）。
- 组长 review 计划：读码核对 8 决策 + 独立跑 tsc/next build + 隔离栈 headless 对截图复验（重点：列表真能滚 / 确认栏非即时生效 / 全文懒取接上 / 模态脱离 overflow）。
- 状态：进行中。

## S-16R 隔离栈双镜像 rebuild + headless 症状级验证（真实数据）

- **环境**：隔离栈 `doctmpl-verify`（server:doctmpl 带 S-14R / frontend:doctmpl 带 S-15R），只 rebuild+recreate server+frontend，postgres/minio 数据不动（5h up healthy）。server /health 200、frontend 200。
- **组长独立复核（不盲信 codex）**：自跑 `tsc --noEmit` exit 0、`next build` exit 0（/doc-collections 编译正常）；读全 `SourceDocumentPickerDialog.tsx` 逐条核 8 决策；确认无孤儿 import、`ui/select` 原生包装、`motion` 在 package.json。清掉 codex 又乱建的 `202605311723-` task 目录（task-id 一致性）。
- **S-15R 选源模态 headless 症状验证**（puppeteer，截图 `/tmp/diag-tray/verify-picker-modal.png`）：
  - 模态居中、**1040×760**、`centeredX=true`（脱离右栏 overflow，对比旧拥挤 popover 质变）。
  - 11 行文档列表，**可滚动**：`hasScrollable=true`、`scrollDelta=563`、`scrollTop 0→120` 生效——**「不能滚」根 bug 修复**。
  - 右侧全文预览：`getDocument` 返回真实 markdown（Transformer 文档 `markdown_len=2719`，正文渲染）；0 字文档（绑定测试文档）正确显示「无正文」（属性栏标 0 字，非 bug）。
  - 属性栏：标签 / 字数 / 更新时间 / **已绑定范式**（测试写作范式A）badge 全present。
  - 顶部搜索 + 更新时间排序 + **标签 chip 筛选行**（#并发控制…#WAL）。
  - 底部**显式确认栏**：已选 N 篇 + 取消 + 确认添加；勾选→确认→模态关闭 + composer 出现 chip（round-trip 通）。取消/关遮罩不回写（draft 语义）。
- **S-14R 文档 AI 摘要 真实 DeepSeek 验证**：
  - `getDocument`(Transformer) 懒触发 → 后台 goroutine 生成真实 AI 摘要（"本文为希望深入理解Transformer架构…系统化的论文阅读路径…"），写入 `attachments.summary` + `summary_source_hash`。
  - server log 确认代码路径：`summary.go:47 record not found`（`doc_summarizer` skill 未 seed → **const fallback 生效**）→ reload → `UPDATE documents SET attachments=...` 仅动 attachments、保存不阻塞（curl 即时返回旧值，摘要 2s 后异步出现）。
  - `source-documents` 返回 `updated_at`（11 文档全带），summary 走 AI 优先降级。
- **结论**：S-14R + S-15R 在真实隔离环境端到端症状级验证通过。截图质感较原"学生作业"弹窗质变。
- **待用户最终浏览器复验**：http://192.168.67.3:3400/doc-collections 模板视图 → 进范式工作台 → 右侧蒸馏对话「浏览文档」→ 新居中模态（搜索/标签/排序 + 左列表滚动 + 右全文预览+属性 + 底部确认）。

## 评审修复（codex 对抗式 review → 组长判定 → 修复）+ 标签抗爆炸

- **codex 对抗式评审**（后台 job，组长定 brief）：诚实确认红线无误，挑出 P0×1/P1×4/P2×3。组长逐条判定（不盲信），处置：
  - **[P0] attachments 并发覆盖**（summary 的 RMW 与 doccollection RunExtraction 的 RMW 互相 clobber 丢键）→ **采纳，组长亲修**：两处都改用 Postgres jsonb `||` 原子 key-level 合并（`gorm.Expr("COALESCE(attachments,'{}'::jsonb) || ?::jsonb")`），行锁内串行、各 patch 不同键互不丢。
  - **[P1] 陈旧摘要**（生成期正文变仍写旧摘要 + 展示不校验哈希）→ **采纳，组长亲修**：`writeDocumentSummary` 写回前重校验 title+markdown 哈希仍等于 genHash，不符则丢弃；`documentDisplaySummary` 改 hash-aware，stale→降级首段，靠 GetDocument 懒触发自愈。
  - **[P1] doccollection.UpdateDocument 未挂 hook** → **降级，不改**：picker 预览走 `api.docCreation.getDocument`→GetDocument→maybeRefresh，任何文档首次预览即自愈；懒生成比每次保存烧 LLM 更省，记为有意设计。
  - **[P1] 绑定查询对协作文档 404 静默"未绑定"** → **采纳，codex 修**：失败态显示「绑定状态未知」。
  - **[P1] 预览缺 AI 摘要** → **采纳，codex 修**：预览属性栏下加 AI 摘要块（`previewDocument.summary`）+ 打开模态 refetch source-documents。
  - **[P2] ADR 并发约束 / title 进 hash / 已选 chip 截断** → 全采纳：ADR 0010 加并发+新鲜度硬约束；`documentSummaryHash(title,markdown)`；已选 chip `max-h-16 overflow-auto`+`max-w-[140px] truncate`。
- **标签抗爆炸（组长本轮实现）**：选源模态标签从平铺改「频次 top-8 快捷 chip + 可搜索『更多标签』popover（计数）+ 已选 chip」混合方案。
- **分工**：红线密集后端（原子合并+hash 新鲜度）组长亲改；隔离前端三处拍 codex 改，组长读码核对 + 独立 tsc/build。codex 又乱建 task 目录 `202606010028-`，已删（task-id 一致性）。
- **构建/测试**：组长独立复核 `go build ./...` exit 0、`go vet` 干净、`go test doccreation+doccollection -count=1` 全 PASS（红线单测更新：哈希含 title、stale 降级）；前端 `tsc --noEmit` exit 0、`next build` ✓。
- **真实 Postgres 症状验证（P0 修复证）**：同一文档先 `POST /documents/:id/extract {type:structure}`（写 structure）→ `getDocument` 触发摘要原子合并 → 复查 attachments = `['structure','summary','summary_source_hash']` **三键共存、无 clobber**。原子 `||` 对真实 PG 执行正确、并发安全由行锁保证。
