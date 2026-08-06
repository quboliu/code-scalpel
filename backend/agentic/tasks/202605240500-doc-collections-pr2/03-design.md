# 03 - 方案设计（PR2 合并版）

- Task ID: 202605240500-doc-collections-pr2
- 日期：2026-05-24
- 合并来源：`_claude-design.md` + `_codex-design-raw.md`
- 前置：PR1 (`8f946a2`) 已 land

## 一、协作记录与分歧决断

两份方案 95% 一致。3 处差异：

| 项 | claude | codex | **最终** | 理由 |
|---|---|---|---|---|
| AI auto-tag 入口 | B1 复用 skill | **B1 + B2 加独立 `/auto-tag` endpoint** | **B1+B2** | 独立 endpoint 调用语义清晰，前端不必走 `extract?type=auto_tag` 二级语义 |
| Pin 入口 | 卡片左上常驻 + DropdownMenu | 全部 DropdownMenu | **全 DropdownMenu** | 减少卡片视觉噪声，单入口更干净 |
| commit 拆分 | 4 个 | 5 个 | **4 个** | codex 拆 2a/2b 都是后端，合一更利于回滚 |
| is_favorite 字段 | 不加 | 加 | **不加** | Pin 和 Favorite 语义重叠，PR2 只加 is_pinned；Favorite 留独立需求 |

## 二、最终方案

### 2.1 Tag Schema 升级（A3）

**新建 `internal/models/tag_metadata.go`**：

```go
type TagMetadata struct {
    Name        string    `gorm:"primaryKey;size:50"`
    Namespace   string    `gorm:"size:20;default:user;index"`  // 'user' | 'auto'
    Color       string    `gorm:"size:32"`                     // 'hsl(180 55% 92%)' 或 hex，空表示 fallback hash
    Description string    `gorm:"type:text"`
    CreatedBy   uuid.UUID `gorm:"type:uuid"`
    CreatedAt   time.Time
    UpdatedAt   time.Time
}
```

**`documents.tags` 不动**（仍 jsonb string[]）—— PR1 兼容；零数据迁移。

**新建 `documents.is_pinned`**：

```go
// internal/models/document.go 加字段
IsPinned bool `gorm:"default:false;index"`
```

**listTags SQL 改 LEFT JOIN**：

```sql
SELECT t.tag, COUNT(*) AS count, COALESCE(m.namespace, 'user') AS namespace, m.color
FROM (
    SELECT jsonb_array_elements_text(tags) AS tag
    FROM documents
    WHERE collection_id = ? AND is_archived = false
) t
LEFT JOIN tag_metadata m ON m.name = t.tag
GROUP BY t.tag, m.namespace, m.color
ORDER BY count DESC, tag ASC
```

**索引**（GORM 自动加 + 显式补）：
- `documents.is_pinned` index（pin 排序需要）
- `tag_metadata(namespace, name)` 复合 index（标签按 namespace 过滤需要）
- `documents.tags` 用 jsonb GIN 索引（已有，PR1 没破坏）

### 2.2 Tag CRUD API

| Endpoint | 用途 | Body / Response |
|---|---|---|
| `PATCH /document-collections/:id/tags/:name` | rename + recolor + describe | `{newName?, color?, description?}` |
| `DELETE /document-collections/:id/tags/:name` | 删除 tag（同时从所有 docs 移除） | — |
| `POST /document-collections/:id/tags/merge` | 合并：`from` → `to` | `{from, to}` |
| `POST /documents/:id/pin` | toggle is_pinned | `{is_pinned: bool}` |
| `POST /documents/:id/auto-tag` | AI 抽 3-5 个 tag（B1+B2 独立 endpoint，内部复用 skill 框架） | `{tags: string[]}` |

rename / merge 用 **DB transaction**：先 update tag_metadata；再 raw SQL 批量替换所有 `documents.tags` 数组里的 tag 字面（`jsonb_set` + array unique）。

### 2.3 AI auto-tag

新增 skill `auto_tag`（seed_skills.go）：

```go
{
    Slug:       "auto_tag",
    Name:       "AI 标签建议",
    Description: "读取文档内容，自动抽取 3-5 个核心主题标签",
    TargetType:  models.SkillTargetDocument,
    Prompt:      `请阅读以下文档，抽取 3-5 个核心主题/技术/概念标签。
输出严格 JSON，无额外文字：{"tags": ["tag1", "tag2", ...]}
规则：
- 小写英文 / 中文短词
- 避免与现有用户 tag 重复（已有 tag: {existing_tags}）
- 避免过宽（"技术"）或过窄（"react-18.2.0"）`,
    OutputShape: `["string"]`,
    LLMProvider: "deepseek",
    LLMModel:    "deepseek-chat",
}
```

新 endpoint `POST /documents/:id/auto-tag`（独立 handler，内部调 RunAutoTag service）：

```go
func (s *Service) RunAutoTag(docID uuid.UUID) ([]string, error) {
    // 1. 取 doc + existing_tags
    // 2. 取 skill auto_tag
    // 3. 调 LLM；prompt 注入 existing_tags
    // 4. JSON parse → []string
    // 5. 合并 documents.tags：existing user tags 在前 + 新增 auto tags 在后（去重）
    // 6. 对每个新增 auto tag upsert tag_metadata(name, namespace='auto')
    // 7. log 事件（成功/失败/解析失败）
    return mergedTags, nil
}
```

LLM 失败：返回 error，**不写 stub**（避免污染数据）；前端展示错误供用户重试。

### 2.4 UI 入口（前端）

| 功能 | 入口 |
|---|---|
| AI auto-tag | `DocSideModules` 第 5 个 module，复用现有「运行/重跑/清空」交互模板；触发 `POST /documents/:id/auto-tag` |
| 标签管理 Dialog | 列表页 tag bar 旁齿轮 icon → `<TagManagerDialog>`：列出所有 tag（含 metadata.color/namespace）+ rename/recolor/delete/merge |
| Pin / Archive / Edit / Delete | DocCard 右上 hover **MoreVertical (⋮)** 替换原 hover Trash，DropdownMenu 含 4 项 |
| Grid / List 视图切换 | tool bar 右侧 `<LayoutGrid/>` / `<List/>` icon switch，状态 localStorage 持久 |

DocCard 排序：is_pinned=true 的 doc 排在所有非 pinned 之前；同组内按 sort_order / updated_at。

### 2.5 PR2 拆分（4 个 commit）

| Commit | 范围 | 工作量 | 验证 |
|---|---|---|---|
| **PR2a 后端 schema + Tag CRUD** | TagMetadata model + AutoMigrate + Document.IsPinned；service.ListTags 改 LEFT JOIN；4 个 Tag/Pin endpoint；go 单测 | 3-4h | `go test ./pkg/api/doccollection/...` + curl |
| **PR2b 前端基础 + DropdownMenu + Pin** | TagPill 接 metadata.color（无则 fallback hash）；DocCard 改 MoreVertical+DropdownMenu（编辑/置顶/归档/删除）；is_pinned 显示 + 排序；TagManagerDialog 完整 UI（rename/recolor/delete/merge）；齿轮 icon 入口 | 3-4h | tsc + vitest + 浏览器 |
| **PR2c AI auto-tag** | seed_skills.go 加 auto_tag；service.RunAutoTag；POST /documents/:id/auto-tag handler；DocSideModules 第 5 module；前端 detail 页 callback | 3-4h | go test + 浏览器 |
| **PR2d Grid/List 切换** | tool bar 加 view switcher；CardList 紧凑视图；localStorage 持久 | 1-2h | 浏览器 |

每个 commit 后独立 `docker rebuild` + 用户阶段性验。

### 2.6 验证策略

**自动**：每个 commit 都跑 `go test` / `npx tsc` / `npx vitest`，并 docker build smoke。

**端到端**（PR2a）：curl 测试每个新 endpoint：
- `curl -X PATCH /tags/foo -d '{"newName":"bar"}'` → 200 + tag rename 生效
- `curl -X POST /tags/merge -d '{"from":"a","to":"b"}'` → 200 + a 消失，b 含 a 原来的 docs
- `curl -X POST /documents/<id>/pin` → toggle 200
- `curl -X POST /documents/<id>/auto-tag` → 200 + tags 返回 + DB 写回

**浏览器**（用户）：每 PR 阶段独立验，详见 04-verification.md 实施后落盘。

## 三、P 级风险评估与回滚

| 项 | 风险 | 严重性 | 缓解 + 回滚 |
|---|---|---|---|
| 新建 tag_metadata 表 | 全新表零冲突 | 低 | 回滚 = DROP TABLE；不影响 documents |
| documents.is_pinned 加字段 | GORM 加字段默认 false | 低 | 回滚 = 删字段（不影响数据） |
| ListTags LEFT JOIN | JOIN 失败导致 tag bar 空 | 中 | COALESCE namespace='user'+color=null 兜底；单测覆盖 |
| Tag rename/merge 级联 | 不在 transaction 内可能脏 | 高 | 用 DB transaction 保证原子；先 update metadata 再 update docs |
| Tag delete 误操作 | 用户合并/删错 | 高 | UI 二次确认 dialog；后端打 audit log（log/info 级即可） |
| AI auto-tag LLM 解析失败 | LLM 输出漂移 | 中 | JSON schema 严格校验；失败返 error 不写 stub；前端展示错误 |
| Pin 字段无后端排序 | UI 显示与数据不一致 | 低 | listDocuments ORDER BY is_pinned DESC, updated_at DESC |

**灰度策略**（本仓库个人/小团队工具）：
- 不做百分比灰度
- 每个 commit 后部署 + 用户立即验
- 加 log/info 埋点：tag rename/merge/delete 次数、auto-tag 成功率与时延

**回滚**：
- 每个 commit 独立 `git revert`
- DB 字段保留（GORM 不会 auto-drop），数据安全

## 四、用户决断（最少 1 个）

| # | 问题 | 选项 |
|---|---|---|
| 1 | PR2 节奏：**4 commit 一波到底**（本 session 全做完，每 commit 部署后用户分别看，全过再统一 push）vs **分 2 段串行**（先 PR2a+2b commit+push+部署+你验完，再开 PR2c+2d） | 一波到底更省 session；分段更利于阶段性反馈 |

A/B/C 决断已经 claude+codex 双推荐 A3+B1+B2，无需问你；如有异议告知即可，否则按方案执行。
