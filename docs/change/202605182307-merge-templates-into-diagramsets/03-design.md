# 03 方案设计 — 把 templates(diagram) 融合进 diagram-sets

## 文档信息

- Task ID: 202605182307-merge-templates-into-diagramsets
- 日期: 2026-05-18

## 总体思路

**以 `diagram_sets` 为主体，吸收 `templates` 体系的全部高级能力（版本/参数化/工作台绑定/双向链接/LLM 提取），保留旧 `/templates/*` endpoint 作为 deprecation 兼容层 30 天。**

### 为什么是 diagram_sets 当主体

| 维度 | templates | diagram_sets | 谁该当主 |
| --- | --- | --- | --- |
| 现有种子 | 0 | 143 builtin（已索引） | ③ |
| 引擎覆盖 | 4 | 6（多 excalidraw/drawio） | ③ |
| 与 /draw 集成 | 无 | DiagramLibrary modal + 另存为图集 | ③ |
| Tag 系统 | jsonb 平铺 | 关联表 + namespace + Locked | ③ |
| 列表 UI | 基础 | grid + 多维筛选成熟 | ③ |
| 版本管理 | template_versions | ❌ | ① |
| 参数化 | theme_config.params + ParamPanel | ❌ | ① |
| 工作台绑定 | codeset_templates | ❌ | ① |

③ 是基础块头，① 是能力配件。把配件焊到块头上，比反向操作小一个数量级。

## A. 数据层改造

### A.1 `diagram_sets` 扩字段

```sql
ALTER TABLE diagram_sets ADD COLUMN slug VARCHAR(255);
CREATE UNIQUE INDEX idx_diagram_sets_slug ON diagram_sets(slug);

ALTER TABLE diagram_sets ADD COLUMN summary TEXT;
ALTER TABLE diagram_sets ADD COLUMN status VARCHAR(32) NOT NULL DEFAULT 'active';
CREATE INDEX idx_diagram_sets_status ON diagram_sets(status);

ALTER TABLE diagram_sets ADD COLUMN owner_id UUID;
CREATE INDEX idx_diagram_sets_owner ON diagram_sets(owner_id);

ALTER TABLE diagram_sets ADD COLUMN category_id UUID;
CREATE INDEX idx_diagram_sets_category ON diagram_sets(category_id);

ALTER TABLE diagram_sets ADD COLUMN latest_version_no INT NOT NULL DEFAULT 1;
```

走 GORM AutoMigrate 自动生成。

### A.2 三张新表（镜像 templates 对应表）

```sql
CREATE TABLE diagram_set_versions (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    diagram_set_id      UUID NOT NULL,
    version_no          INT NOT NULL,
    title               VARCHAR(255),
    system_prompt       TEXT NOT NULL DEFAULT '',
    instruction_prompt  TEXT NOT NULL DEFAULT '',
    content_schema      JSONB NOT NULL DEFAULT '{}',
    template_body       TEXT NOT NULL,
    content_json        JSONB,
    theme_config        JSONB NOT NULL DEFAULT '{}',
    validation_rules    JSONB NOT NULL DEFAULT '{}',
    is_default          BOOLEAN NOT NULL DEFAULT FALSE,
    created_by          UUID,
    created_at          TIMESTAMP NOT NULL DEFAULT NOW(),
    UNIQUE (diagram_set_id, version_no)
);
CREATE INDEX idx_diagram_set_versions_default ON diagram_set_versions(is_default);

CREATE TABLE diagram_set_extractions (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    source_diagram_set_id        UUID NOT NULL,
    source_diagram_set_version_id UUID NOT NULL,
    source_artifact_id  UUID,
    extraction_type     VARCHAR(32) NOT NULL,
    status              VARCHAR(32) NOT NULL DEFAULT 'pending',
    extracted_content   JSONB,
    edited_content      JSONB,
    extracted_meta      JSONB NOT NULL DEFAULT '{}',
    saved_as_version_id UUID,
    model_provider      VARCHAR(64),
    model_name          VARCHAR(128),
    created_by          UUID NOT NULL,
    created_at          TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_diagram_set_extractions_source ON diagram_set_extractions(source_diagram_set_id, source_diagram_set_version_id);

CREATE TABLE codeset_diagram_sets (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id          UUID NOT NULL,
    diagram_set_id      UUID NOT NULL,
    version_id          UUID,
    user_id             UUID NOT NULL,
    binding_type        VARCHAR(32) DEFAULT 'manual',
    description         TEXT DEFAULT '',
    tags                JSONB DEFAULT '[]',
    relevance_score     NUMERIC(5,2),
    created_at          TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMP NOT NULL DEFAULT NOW(),
    UNIQUE (project_id, diagram_set_id)
);
CREATE INDEX idx_codeset_diagram_sets_user ON codeset_diagram_sets(user_id);
```

`document_links` 表暂不动（双向引用 templates 系仍有 source_template_id 列）；M2 时新增 polymorphic source_kind 列以同时支持 templates 和 diagram_sets，或直接新增 `source_diagram_set_id` + `target_diagram_set_id` 列共存。**采用共存方案**（更安全，不破坏既有 templates 列）。

### A.3 GORM model 新增

```go
// internal/models/diagram_set_version.go
type DiagramSetVersion struct {
    ID                uuid.UUID
    DiagramSetID      uuid.UUID
    DiagramSet        DiagramSet `gorm:"foreignKey:DiagramSetID"`
    VersionNo         int
    Title             string
    SystemPrompt      string
    InstructionPrompt string
    ContentSchema     string
    TemplateBody      string
    ContentJSON       *string
    ThemeConfig       string
    ValidationRules   string
    IsDefault         bool
    CreatedBy         *uuid.UUID
    Creator           *User `gorm:"foreignKey:CreatedBy"`
    CreatedAt         time.Time
}

// internal/models/diagram_set_extraction.go  — 字段同 TemplateExtraction，外键改向
// internal/models/codeset_diagram_set.go     — 字段同 CodesetTemplate，TemplateID → DiagramSetID
```

`DiagramSet` 主 model 扩 5 个字段，加 `Versions []DiagramSetVersion` 关联。

### A.4 seed 改造（M1 关键）

```go
// internal/bootstrap/migrate_diagram_templates.go 末尾追加：
// 每写入一条 diagram_sets builtin 行，同步插一条 diagram_set_versions(version_no=1, is_default=true)
//   - template_body = source（复制一份做 latest 快照保留）
//   - title = "v1 — 初始内置版本"
//   - theme_config = '{}' （builtin 暂无参数化）
//   - 整批包在事务里
```

幂等性策略：版本表 `(diagram_set_id, version_no)` unique；二次启动检测到 diagram_set_id 已有 v1 时跳过。

## B. 后端 API 改造

### B.1 新建 4 个 sub-handler

| 文件 | 路由 prefix | 内容 |
| --- | --- | --- |
| `pkg/api/diagramset/versions.go` | `/diagram-sets/:id/versions` | List/Create/Get 单版本 |
| `pkg/api/diagramset/extractions.go` | `/diagram-sets/:id/extractions` + `/diagram-sets/:id/versions/:vid/extract` + `/extractions/:id` | LLM 提取 |
| `pkg/api/diagramset/doclinks.go` | `/diagram-sets/:id/links/outgoing` + `/backlinks` + `/diagram-sets/:id/versions/:vid/links/sync` + `/diagram-sets/search-fulltext` + `/diagram-sets/link-graph` | 双向链接 |
| `pkg/api/diagramset/workspace_binding.go` | `/projects/:pid/workspace/diagram-sets` (+ List/Bind/Unbind/Upload) | 工作台绑定 |

### B.2 旧 endpoint 处理

`pkg/api/template/handler.go / extraction / doclink / workspace` 全部**保留**，handler 内部读旧表，response header 加：

```
Deprecation: true
Sunset: 2026-06-17     // 30 天后
Link: </diagram-sets/...>; rel="successor-version"
```

并在 service 层调用日志中 `slog.Warn("deprecated /templates/* called", "path", ...)`。

### B.3 service 层共享

旧 template service 与新 diagram_set service 中相同算法（如 ListVersions / CreateVersion 的版本号自增、is_default 切换等）**抽到公共包 `pkg/api/shared/versioning`** 复用，避免拷贝代码导致漂移。

## C. 前端改造

### C.1 新增页面 `/diagram-sets/[id]/page.tsx`

复制 `web/app/src/app/(dashboard)/graph-templates/[templateId]/page.tsx` 的全部 UI 结构，改：

- `api.templates.get` → `api.diagramSets.get`
- `api.templates.versions / createVersion` → `api.diagramSets.versions / createVersion`
- `api.workspace.bindTemplate` → `api.workspace.bindDiagramSet`
- 顶部"返回"链接：`/graph-templates` → `/diagram-sets`
- builtin 行 UI：`source_kind=='builtin'` 时，"保存存档"按钮加 tooltip 提示"复制为我的"流程

### C.2 列表页 `/diagram-sets/page.tsx` 加新建按钮

复用 graph-templates 列表的折叠表单（name + engine select + slug 预览），提交后 POST `/diagrams` 拿到 id，router.push 到 `/diagram-sets/[id]`。

### C.3 抽屉 `DiagramDetailDrawer.tsx` 加跳详情入口

footer 加按钮：「打开完整编辑器 →」`<Link href={`/diagram-sets/${diagram.id}`}>`。

### C.4 navbar 改造

`web/app/src/components/layout/top-navbar.tsx` 删除：

```ts
{ href: '/graph-templates', label: t('layout.graphTemplates'), icon: Network },
```

### C.5 redirect 旧路径

`/graph-templates/page.tsx`：替换为 server-side redirect 到 `/diagram-sets`
`/graph-templates/[templateId]/page.tsx`：替换为 server-side redirect 到 `/diagram-sets/[templateId]`

Next.js App Router 用 `redirect()` from `next/navigation`，server component。

### C.6 api.ts 加新命名空间

```ts
api.diagramSets = {
    list, create, get, update, delete, reindex, search,  // 现有
    versions: (id) => fetchApi(...),
    createVersion: (id, body) => fetchApi(...),
    getVersion: (id, vid) => fetchApi(...),
    extractions: (id) => fetchApi(...),
    runExtraction: (id, vid, type) => fetchApi(...),
    linksOutgoing: (id) => fetchApi(...),
    linksBacklinks: (id) => fetchApi(...),
    syncLinks: (id, vid) => fetchApi(...),
}

api.workspace.bindDiagramSet = (pid, dsid) => ...
api.workspace.listDiagramSetBindings = (pid) => ...
api.workspace.unbindDiagramSet = (pid, bid) => ...
```

旧 `api.templates / api.workspace.bindTemplate` 保留兼容 30 天。

## D. 8 条归一化规则（防止融合期混乱）

| # | 规则 |
| --- | --- |
| 1 | **来源只用 source_kind**（builtin/user/ai_generated）；旧 `visibility` 列在 templates 表保留但 diagram_sets 不引入 |
| 2 | **Tag 只走 diagram_tags 关联表**（namespace + weight + Locked）；新建图集时 dto 接收 `["tag1", "tag2"]` 拍平字符串数组，内部转关联表行 |
| 3 | **summary = 列表卡片摘要 ≤200 字符**；**description = 详情页全文**；新建时 summary 留空则取 description 首行 |
| 4 | **owner_id = 真实归属外键**；**author = 展示署名字符串**。builtin 行：owner_id=NULL + author='系统内置' |
| 5 | **builtin 行不可编辑**：name/description/tag/source 全部 disable；UI 上"复制为我的"产出新 source_kind=user 行让用户魔改 |
| 6 | **术语统一**：内部代码、API URL、前端 i18n 一律用 "图集 / diagram set"；"模板 / template" 仅在 deprecated 路径保留 |
| 7 | **创建入口三条路最终都进 diagram_sets**：列表"新建" + /draw 另存为 + AI 生成。区别仅在 source_kind |
| 8 | **status 默认值**：builtin=active；user 新建=draft；后续提升到 active 走 UPDATE |

## E. 分阶段实施

| 阶段 | 内容 | 验证 |
| --- | --- | --- |
| **M1** | DB schema 扩 + 3 张新表 + GORM model + AutoMigrate + seed 同步插 v1；二次启动幂等 | SELECT COUNT(*) FROM diagram_set_versions = 143（首次 + 二次重启） |
| **M2** | 后端 13 个新 endpoint + service 层（4 个 sub-handler） | 用 curl 把 #6-15 共 10 项 API 验收清单全跑过 |
| **M3** | 数据迁移脚本（templates → diagram_sets）；实质 no-op；单测覆盖"如果未来 templates 有数据要迁"的逻辑 | go test ./internal/bootstrap/migrate_legacy_test.go |
| **M4** | 前端全屏详情页 + 列表"新建"按钮 + 抽屉跳详情入口 + api.ts 新命名空间 | 浏览器 SSR 200 + 截图 |
| **M5** | navbar 改造 + 旧 /graph-templates redirect | 浏览器访问 /graph-templates 看到 302 → /diagram-sets |
| **M6** | 旧 /templates/* + /extractions/* + /links/* + /workspace/templates 加 Deprecation header + service 层 warn log | curl -I /templates 看 header；查 server log |

## F. 风险评估（P 级附加要求）

| # | 风险 | 概率 | 影响 | 缓解 |
| --- | --- | --- | --- | --- |
| 1 | AutoMigrate 在生产存量数据上跑挂 | 低 | 严重 | 本任务**不直接上生产**；改动经过本地 + staging 完整验证后才进 main；生产升级前 DBA 单独跑 schema diff |
| 2 | 旧 codeset_templates 已有 binding，融合后 /codesets 工作台看不到 | 当前 0 行无影响 | 严重 | M2 service 层兼容读两个表，UI 端合并展示 |
| 3 | 前端 redirect 把用户书签的 /graph-templates/:uuid 弄丢 | 中 | 中 | redirect 时保留 templateId 路径段（→ diagram-sets/:id），id 类型一致直接复用 |
| 4 | 旧 templates API 还有第三方调用方未发现 | 低（内部仓库） | 中 | grep 全代码 + 30 天 deprecation 期 + 监控 warn log |
| 5 | diagram_set_versions seed 重复插（migration 不幂等） | 中 | 中 | 包事务 + (diagram_set_id, version_no) unique constraint |
| 6 | embedding 索引在新 version 触发但没必要 | 中 | 低 | service 层加 explicit reindex 触发条件（只 source 真变化时触发） |
| 7 | i18n 字符串还在用 "templates.*" key | 高 | 低 | M5 时统一改 i18n key 到 "diagramSets.*"，加 fallback 兼容 |
| 8 | M7 物理下线时其他人依赖旧表已建索引视图 | 低 | 中 | 30 天 deprecation 期 + M6 warn log 全量收集后再决定下线时间 |

## G. 回滚方案

每个 milestone 独立 commit。回滚顺序与实施反向：

- M6 回滚：删 Deprecation header（无副作用）
- M5 回滚：恢复 navbar 入口 + 删 redirect
- M4 回滚：删 `/diagram-sets/[id]/page.tsx` + 复原 api.ts
- M3 回滚：删迁移脚本（脚本本身 no-op 无副作用）
- M2 回滚：删 4 个 sub-handler；路由注册随之消失
- M1 回滚：DROP 3 张新表 + DROP 5 列；需要 down-migration 脚本

**M1 是不可平滑回滚的边界**（涉及 schema）。M1 上线后再回滚需要 down-migration + 数据备份。M1 之前的任何 milestone 都可 git revert 单步回滚。

## H. 灰度建议

- 本任务在仓库范围是"应用层 + DB schema 改造"，无前端 ABT 用户分桶概念
- M1 上线推荐时段：dev → staging → prod 顺序
- M5 入口合并必须**与 M4 全屏详情页同时上线**，否则用户点开 redirect 后看到旧 UI 缺能力会困惑
- 30 天 Deprecation 期内每日扫 warn log 一次，看是否还有调用方

## I. 监控观察点

- `slog.Warn("deprecated /templates/* called")` 日志行数随时间下降
- 数据库 `diagram_set_versions` 行数 = `diagram_sets builtin` 行数（first-boot 后）
- 前端 `/diagram-sets/[id]` 错误率
- 旧 `/templates/*` 调用 QPS（M6 之后）
- `codeset_diagram_sets` 表行数增长（用户使用率指标）

## J. 验证方案（每 milestone）

复用 01-requirements.md 的 25 项验收清单。每个 milestone 完成后跑对应子集（数据层/API/前端各自分组）。
全部 milestone 完成后再做整体 e2e。

每项验证必须满足 CLAUDE.md「调试纪律」的"症状级证据"：
- 数据层：postgres 直查 row count + 部分字段抽样
- API：curl + JSON response 摘要
- 前端：浏览器 SSR 200 + 关键 DOM 元素存在
