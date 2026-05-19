# 01 需求分析 — templates API 等价替换为 diagram-sets / document-collections

## 文档信息

- Task ID: 202605191058-migrate-templates-api-to-diagramsets-and-doccollections
- 任务级别: A 级（多文件改动 + 后端契约改）
- 发起背景: templates → diagram-sets 融合的「半成品」收口；起因是顶部图集 / 文档集页已切到新 API，但 Studio 工作台 + agent 卡组运行页仍依赖老 `api.templates`，导致沉默失败
- 日期: 2026-05-19

## 需求背景

前置融合任务（202605182307）只完成了顶部入口的迁移：

- ✅ `/diagram-sets` 已切到 `api.diagramSets`（新 API，对应后端 `pkg/api/diagramset`）
- ✅ `/doc-collections` 已切到 `api.docCollections + api.documents`（新 API，对应后端 `pkg/api/doccollection`）
- ❌ `/codesets/[id]/studio` 仍调 `api.templates.list({kind})` + `api.templates.versions()`
- ❌ `/codesets/[id]/agent/run/[slug]` 同上

DB 实际状态：

- `templates` 表 **0 行**（数据已迁出）
- `diagram_sets` 表 143 行（前端图集页正常显示）
- `documents` 表 20 行 / `document_collections` 表 1 行

因此 Studio 现在调老 API 拿回空数组，下拉框为空，**完全无法选模板进行生成**。这就是融合架构图里 P2 流程图描述的沉默失败链路。

## 目标

把所有调用 `api.templates.*` 的前端路径切到新 API：

- `api.templates.list({kind:'diagram'})` → `api.diagramSets.list(...)`
- `api.templates.list({kind:'document'})` → `api.docCollections.listDocuments(...)` / `api.docCollections.list()`
- `api.templates.versions(id)` → `api.diagramSets.versions(id)` （仅 diagram 路径有等价物）

同步改造后端契约：

- `POST /generation/runs` 的请求字段 `template_id` + `template_version_id` 替换为 `diagram_set_id` + `diagram_set_version_id` （或新设计的 `source_id` + `source_kind`）
- `agent.runCard` 的 `options.template_id` / `options.template_version_id` 同上
- `pkg/generation` 运行时层的 `ExecutionData.Template` / `.Version` 改为中性 `Source` 抽象，从 diagram_set / document 加载

## 非目标

- **不做** Studio 与 QA 的 chat 化合并（这是未来 Phase 2 的产品级重设计）
- **不做** "paper" 卡组的新增（依赖本任务完成的等价替换基础，作为独立任务后续推进）
- **不做** 老 templates 表 + `pkg/api/template` 包的物理删除（M7，独立任务，等本任务确认 0 调用方后再做）
- **不做** 老卡组 `gen-diagram` / `gen-document` 的下线（取决于用户对 paper 卡的设计决策）
- **不做** documents 拓展 version 机制（依赖产品决策，见下「关键产品断裂」）

## 输入输出

### 输入

- 前端：`web/app/src/lib/api.ts` 的 `api.templates` namespace 调用方共 4 处（Studio 1 处 list × 2 + 1 处 versions，agent run 1 处 list × 2 + 1 处 versions）
- 后端：
  - `pkg/api/generation/service.go` 的 `CreateRun` / `RetryRun` / cancel 链路
  - `pkg/agent/engine.go` 的 `executeCardStrategy` 拼装 `template_id` 变量
  - `pkg/agent/generation_tools.go` 的 `generate_with_template` 工具签名
  - `pkg/generation/{prompt,renderer,orchestrator}.go` 对 `execData.Template` / `.Version` 的引用
  - `internal/models/generation_run.go` 的 `TemplateID` / `TemplateVersionID` 字段

### 输出

- 前端 2 个 page 切到新 API，下拉框能拉到 143 个 diagram_set + 20 个 document
- 后端 generation + agent 链路改用新 source 概念，能正常生成产物
- 全量 5 份交付文档 + commands.md
- 通过 `go build ./...` + `go test ./...` + docker compose build + 浏览器手动验证

## 影响范围

| 层 | 影响包/文件 | 改动性质 |
| --- | --- | --- |
| 前端 page | `studio/page.tsx` + `agent/run/[slug]/page.tsx` | 调用替换 + 类型替换 |
| 前端 lib | `lib/api.ts` 类型定义 | `Template` 类型可继续保留（漂浮不删），但 page 不再依赖 |
| 后端 HTTP DTO | `pkg/api/generation/dto.go` | 字段重命名 |
| 后端 service | `pkg/api/generation/service.go` | 查 diagram_set 而非 template |
| 后端 agent | `pkg/agent/engine.go` + `pkg/agent/generation_tools.go` | 工具签名 + 变量 |
| 后端 runtime | `pkg/generation/{prompt,renderer,orchestrator,execution-loader}.go` | `ExecutionData` 结构改造 |
| 后端 model | `internal/models/generation_run.go` | 字段名 / 关联表改 |
| DB schema | `generation_runs` 表 | `template_id` 列改 `source_id` + `source_kind`（或新加列） |
| DB schema | `card_decks` 表（如有 template_id 列） | 同上 |

## 约束条件

1. **不破坏顶部入口**：图集页 / 文档集页已经用新 API 在工作，不能因为本任务回退或退化
2. **GenerationRun 历史数据兼容**：generation_runs 表如有存量数据，迁移脚本需妥善处理 template_id 列（实际可能也是空表，需先查）
3. **agent SSE 流式不能断**：`agent.runCard` 的 SSE 协议契约不变，只改请求体字段
4. **产物 artifacts 链路不能断**：artifacts 表的关联字段（如有 template_id 关联）需保留可追溯性
5. **必须验证生成端到端走通**：浏览器选 diagram_set → 生成 → 拿到 artifact，否则不算闭环

## 风险点

### 高风险

1. **`pkg/generation` 运行时层耦合深**：`prompt.go` / `renderer.go` / `orchestrator.go` 都直接读 `execData.Template.Kind` + `.Engine` + `Version.TemplateBody`。改造需要小心保留 LLM prompt 的输出格式
2. **GenerationRun model 字段迁移**：表结构 `template_id` 列改名 / 加新列，老数据需要回填或迁移
3. **document 路径根本性产品概念断裂**（见下）

### 中风险

4. **agent 卡组里 `gen-document` 这张卡的命运未定**：本任务范围只迁移调用，不删卡组；但若改完 document 路径在新世界没意义，可能要带着卡组一起决策
5. **codeset_diagram_sets 绑定**：之前 task 202605182307 加了这张表，但 codeset_templates 老表还在；本任务暂不动 codeset_templates，但要确保新 API 不依赖它

### 低风险

6. 前端类型导入：`Template` / `TemplateVersion` 类型在 `lib/api.ts` 还会被引用（gen run 的关联类型），暂时不删，只是 page 不再用
7. i18n：可能要为新错误码加几条 i18n key

## 关键产品断裂：document 路径在新世界无 1:1 等价物

| 维度 | 老 templates(kind='document') | 新 documents（DocumentCollection 下） |
| --- | --- | --- |
| 概念 | **生成文档用的 prompt 模板** | **已编辑的 markdown 内容** |
| 字段 | `template_body`（prompt 模板正文）、`system_prompt`、`instruction_prompt`、`content_schema` | `content` (Plate JSON)、`markdown`、`tags`、`framework` |
| 版本机制 | TemplateVersion 表（多版本） | **无版本表**，只有单一 Document |
| 用途 | Studio 选模板→ LLM 用 template_body 作为生成指令 → 出新文档 | doc-collection 页查看 / 标签筛选 / 阅读 |

**结论：document 模板这个概念在新架构中实际上已经不存在了**。Studio 的 `mode='document'` 路径迁移到新 API 后，**没有任何东西能扮演旧 templates(kind='document') 的"prompt 模板"角色**。

需要用户拍板：

### 方案 D1：document 路径暂时砍掉
- Studio 只保留 `mode='diagram'`，document 选项灰掉或移除
- agent 卡组的 `gen-document` 同步禁用（运行时会报"暂不支持"）
- 之后做 "paper" 卡时再补 document 生成概念
- **优点**：本任务最小化，不引入新设计
- **缺点**：document 生成能力暂时丢失（虽然现在就因为表空也用不了）

### 方案 D2：给 documents 加 versions + prompt 字段
- 新建 `document_versions` 表，结构镜像 `diagram_set_versions`
- documents 表加 `latest_version_no` / `source` 等列（参考 diagram_set 的扩展套路）
- Studio mode='document' 完整保留
- **优点**：能力完整，对称
- **缺点**：等于"重做一遍 diagram 融合"，工作量大；且产品上 documents 是不是该被"prompt 化"存疑（doc-collection 本意是知识库阅读）

### 方案 D3：document 改成"参考资料"语义（推荐）
- Studio mode='document' 改成"选择参考文档（attachable context）"
- 用户选 1~N 个 documents 作为生成时的 context，不再作为 prompt 模板
- 真正的 prompt 模板只来自 diagram_set（即使输出是 markdown 文档）
- 等于把 documents 的产品定位从「输出物模板」改成「输入物素材」
- **优点**：尊重 documents 在新架构里的语义；为未来"paper"卡的「图集模板 + 参考文档」模式铺路
- **缺点**：UI 改造比 D1 多

## 验收标准

| ID | 验收项 |
| --- | --- |
| AC1 | Studio 页面 mode='diagram' 下拉框显示 143 个 diagram_set（DB 实际数量） |
| AC2 | Studio 页面选 diagram_set → 选 version → 填 goal → 点生成，能创建出 GenerationRun 记录，状态从 pending → running → success |
| AC3 | 生成成功后 artifacts 表新增一行，前端能查看产物内容 |
| AC4 | agent 卡组 `gen-diagram` 运行页能选 diagram_set + version 并跑通 SSE 流式生成 |
| AC5 | document 路径按方案 D1/D2/D3 决议落地，并通过对应验收（D1 = 灰掉、D2 = 同 AC1-3 但用 document_version、D3 = 选附件并能附入生成 prompt） |
| AC6 | `go build ./...` 通过、单测通过、docker build 通过 |
| AC7 | 顶部图集页 / 文档集页 / draw 页均不回退（regression check） |
| AC8 | 5 份交付文档 + commands.md 齐全 |

## 待决策点（开工前需用户确认）

1. **document 路径方案 D1 / D2 / D3 选哪个？** — 决定本任务的最终范围
2. **`pkg/generation` 运行时 `ExecutionData` 抽象层是新建 interface 还是改 struct？** — 设计阶段处理，03-design 文档定稿
3. **DB 迁移策略**：`generation_runs.template_id` 列是改名还是新加列 + 老列保留？现在表里有几行存量数据？需要后续摸一下
