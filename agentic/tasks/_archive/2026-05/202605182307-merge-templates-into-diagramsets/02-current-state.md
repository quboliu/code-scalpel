# 02 现状分析 — templates 与 diagram_sets 双系统全图

## 文档信息

- Task ID: 202605182307-merge-templates-into-diagramsets
- 日期: 2026-05-18

## A. 数据模型字段全集

### templates 体系（6 张表）

#### 1. `templates`（主表，当前 0 行）

| 字段 | 类型 | 备注 |
| --- | --- | --- |
| id | uuid pk |  |
| kind | varchar(32), idx | 'diagram' / 'document' |
| engine | varchar(32), idx | mermaid/d2/graphviz/plantuml |
| category_id | uuid? idx | → template_categories |
| owner_id | uuid? | → users |
| name | varchar(255) |  |
| slug | varchar(255) **unique** |  |
| summary | text |  |
| tags | jsonb default '[]' | 平铺字符串数组 |
| status | varchar(32) default 'draft', idx | draft/active/archived |
| visibility | varchar(32) default 'system', idx | system/private |
| latest_version_no | int default 0 |  |
| created_at / updated_at | timestamp |  |

#### 2. `template_versions`

| 字段 | 类型 | 备注 |
| --- | --- | --- |
| id | uuid pk |  |
| template_id | uuid + version_no 联合 unique |  |
| version_no | int |  |
| title | varchar(255) |  |
| system_prompt / instruction_prompt | text |  |
| content_schema | jsonb '{}' |  |
| template_body | text **not null** | 源码本体 |
| content_json | jsonb? |  |
| theme_config | jsonb '{}' | **关键**：ParamPanel 用的 `params` 子字段存这里 |
| validation_rules | jsonb '{}' |  |
| is_default | bool, idx |  |
| created_by | uuid? | → users |
| created_at | timestamp |  |

#### 3. `template_categories`

字段省略，含 kind/name/slug；用于详情页"分类"展示。

#### 4. `template_extractions`

| 字段 | 备注 |
| --- | --- |
| source_template_id, source_version_id | 复合 idx → 来源 |
| source_artifact_id? |  |
| extraction_type | 'structure' / 'format' / 'reasoning' |
| status | pending/processing/completed/failed |
| extracted_content / edited_content | jsonb? |
| saved_as_version_id? | → 反向"另存为新版本" |
| model_provider / model_name |  |

#### 5. `codeset_templates`（工作台绑定）

| 字段 | 备注 |
| --- | --- |
| project_id, template_id | 复合 unique idx |
| version_id? |  |
| user_id |  |
| binding_type default 'manual' |  |
| description, tags(jsonb), relevance_score |  |

#### 6. `document_links`（双向 wiki 链接）

| 字段 | 备注 |
| --- | --- |
| source_template_id, source_version_id, target_template_id |  |
| anchor_text, context_snippet, block_index |  |

### diagram_sets 体系（3 张表）

#### 1. `diagram_sets`（主表，当前 143 builtin + 用户图）

| 字段 | 类型 |
| --- | --- |
| id | uuid pk |
| name | varchar(255) |
| engine | varchar(32), idx |
| source | text **not null** |
| description | text |
| thumbnail | varchar(512) | 当前 builtin 全空 |
| author | varchar(255) |
| source_kind | varchar(32), idx | 'builtin' / 'user' / 'ai_generated' |
| created_at / updated_at | timestamp |

#### 2. `diagram_tags`（关联表 + 命名空间 + 权重 + lock）

| 字段 | 备注 |
| --- | --- |
| diagram_id + namespace + tag | 三联 pk |
| namespace | 'auto' / 'user' |
| weight | float default 1.0 |
| locked | bool default false |

#### 3. `diagram_embeddings`（向量索引）

| 字段 | 备注 |
| --- | --- |
| diagram_id + kind + model | 三联 pk |
| kind | 'content' / 'style' |
| dim, vector(pgvector) |  |
| indexed_at |  |

## B. 后端 API 全集（待融合的 templates 周边）

### `pkg/api/template/handler.go`

```
GET    /template-categories
GET    /templates
POST   /templates
GET    /templates/:id
PUT    /templates/:id
GET    /templates/:id/versions
POST   /templates/:id/versions
GET    /templates/:id/versions/:versionId
```

### `pkg/api/extraction/handler.go`

```
POST   /templates/:id/versions/:versionId/extract
GET    /extractions/:id
PUT    /extractions/:id
GET    /templates/:id/extractions
```

### `pkg/api/doclink/handler.go`

```
GET    /templates/:id/links/outgoing
GET    /templates/:id/links/backlinks
POST   /templates/:id/versions/:versionId/links/sync
GET    /templates/search
GET    /templates/link-graph
```

### `pkg/api/workspace/handler.go`

```
GET    /projects/:pid/workspace/templates
POST   /projects/:pid/workspace/templates
DELETE /projects/:pid/workspace/templates/:bindingId
POST   /projects/:pid/workspace/upload-template
```

### `pkg/api/diagramset/handler.go`（现有）

```
GET    /diagrams
POST   /diagrams
GET    /diagrams/:id
PATCH  /diagrams/:id
DELETE /diagrams/:id
POST   /diagrams/:id/reindex
POST   /diagrams/search    （向量相似度搜索）
```

合计：旧 templates 体系 **20 个 endpoint**，diagram_sets 体系 **7 个 endpoint**。
本融合需要在 diagram_sets 体系上**新增 13 个 endpoint** 完整接住 templates 全部 20 个能力。

## C. 前端页面 UI 元素全集

### 1. `/graph-templates`（列表）

文件：`web/app/src/app/(dashboard)/graph-templates/page.tsx`（133 行）

- 顶 header：标题 + 「新建模板」按钮
- 折叠表单：name + engine select（mermaid/graphviz/d2/plantuml）+ slug 预览
- 列表：`<TemplateList kind="diagram" basePath="/graph-templates" />`

### 2. `/graph-templates/[templateId]`（详情）

文件：`web/app/src/app/(dashboard)/graph-templates/[templateId]/page.tsx`（302 行）

- 顶 header：返回 + 标题 + 引擎徽章
- "添加到 Codeset" select（绑定到工作台）→ `api.workspace.bindTemplate`
- "保存存档" 按钮 + 命名 dialog → `api.templates.createVersion`
- 左侧 textarea 源码编辑
- 右侧 `<GraphRenderer>` 实时预览
- `<ParamPanel>` 参数面板（影响渲染的 preamble）
- 存档点时间线（最新高亮，旧版本「恢复」）
- **没有删除按钮**；**没有改名/描述/tag 入口**

### 3. `/diagram-sets`（列表）

文件：`web/app/src/app/(dashboard)/diagram-sets/page.tsx`（170 行）

- 顶 header：标题 + 描述
- 筛选区：搜索框 + 引擎下拉（6 引擎）+ source_kind 下拉 + tag 多选
- grid 卡片列表（`DiagramCard` 共用 /draw 组件）
- 一次拉 200 条（无虚拟滚动）
- 点卡片打开抽屉
- **当前没有"新建"按钮**（新建走 /draw 另存为）

### 4. `/diagram-sets` 抽屉 `DiagramDetailDrawer`（198 行）

- 标题 + 引擎徽章 + builtin 徽章
- 名称 input（builtin disabled, 失焦保存）
- 描述 textarea（builtin disabled）
- `<TagEditor>`（builtin disabled）
- 源码 pre（**只读**）+ "在 Draw 中打开" 链接（**当前死链**：见 task #18-A）
- 重新索引按钮
- 删除按钮（builtin 不显示）
- 字符数 / 行数统计
- **当前没有跳全屏详情页的入口**

## D. cmd/server/main.go 当前 seed 序列

```
1. EnsureDemoUser
2. EnsureSystemTemplates           ← dead code，no-op
3. MigrateDocTemplatesToCollections ← templates 空，no-op
4. EnsureBuiltinDiagramSetsFromTemplates  ← 137 → diagram_sets
5. MigrateMarkdownTemplatesToCollections  ← 20 → documents
6. BackfillDocumentFrameworks
7. EnsureSystemCardDecks            ← 7 → card_decks
8. EnsureSystemDiagrams             ← 6 P1 → diagram_sets
```

## E. /draw 集成点

- `/draw` toolbar 内 `DiagramLibrary` modal：用户从 builtin 列表选一行 → `onInsert(source, engine)` → 注入编辑器
- "另存为图集"按钮 → `POST /diagrams`（产出 source_kind=user 行）
- `DiagramCard` 组件：`/diagram-sets` grid 模式 + `DiagramLibrary` modal compact 行模式 双用
- **`/draw#load-diagram=:id` hash 协议未对接**（task #18-A 修复）

## F. 已知缺口与混乱点（融合要解决）

| # | 现状 | 融合后归一 |
| --- | --- | --- |
| 1 | visibility(system/private) ∥ source_kind(builtin/user/ai_generated) 双轨 | 只留 source_kind |
| 2 | templates.tags(jsonb 平铺) ∥ diagram_tags(关联表 + namespace + weight + locked) | 只留 diagram_tags |
| 3 | templates.summary ∥ diagram_sets.description | 两个共存：summary=短摘要，description=长描述 |
| 4 | templates.owner_id ∥ diagram_sets.author 字符串 | owner_id=外键真实归属，author=展示署名（两者正交） |
| 5 | template_versions.template_body ∥ diagram_sets.source | source 留作 latest 快照；版本走新建的 diagram_set_versions 表 |
| 6 | "模板"一词被滥用（templates / card_decks / diagram_sets.builtin 都叫模板） | 内部统一术语：**图集**=主体，**模板**仅在 deprecated 路径保留 |
| 7 | builtin 编辑性散乱（抽屉里 name/desc/tag disable，但没有统一策略） | 统一规则：builtin 名/描/tag/source 一律 disable；只允许 reindex + view |

## G. 数据库当前实际状态（2026-05-18 验证）

```
diagram_sets builtin: 143（78 d2 + 39 graphviz + 21 mermaid + 3 plantuml + 1 drawio + 1 excalidraw）
diagram_sets user/ai_generated: 0
templates 全部 kind: 0
template_versions: 0
template_extractions: 0
template_categories: 待查（可能有 builtin 行）
codeset_templates: 0
document_links: 待查
```

→ 因 templates 几乎全空，**数据迁移本身是 no-op**，融合任务的主要工程量在 schema + API + 前端，而非数据搬运。
