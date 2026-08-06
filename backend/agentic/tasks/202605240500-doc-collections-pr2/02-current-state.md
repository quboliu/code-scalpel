# 02 - 现状分析（PR2）

- Task ID: 202605240500-doc-collections-pr2
- 日期：2026-05-24

数据来源：Explore subagent + 直接 Read。PR1 已经摸过卡片现状（详见 PR1 任务 02），本文聚焦 PR2 触达的后端 / agent / migration / UI 复用点。

## 一、DB migration 现状

- 仓库用 GORM AutoMigrate，加字段在 model 即可生效（`cmd/server/main.go:101-136`）
- 无显式 .sql migration 文件
- 前置迁移任务在 AutoMigrate 之前跑（`cmd/server/main.go:80-98`）

## 二、Document model 字段（`internal/models/document.go`）

```go
ID, CollectionID, ParentID, Title, Icon
Tags string  // jsonb '[]'
Content, Markdown, Framework string
Attachments string  // jsonb {structure, format, reasoning}
SortOrder, WordCount int
IsArchived bool  // 索引
CreatedBy uuid.UUID  // 索引
CreatedAt, UpdatedAt time.Time
```

**不存在**：`is_pinned`、`is_favorite`、tag metadata 表

## 三、标签查询链路（`pkg/api/doccollection/service.go`）

- `ListTags`（226-254）：`jsonb_array_elements_text(tags)` 聚合 → `[]TagCount{Name, Count}`
- `ListDocuments` tag 过滤（205-222）：`tags::jsonb @> ?::jsonb`（单 tag 包含）
- `UpdateDocument`（502）：`updates["tags"] = normalizeTags(*req.Tags)` 通过 PATCH /documents/:id 整数组替换
- **不存在**：专用 tag 增删 / rename / merge / recolor endpoint

## 四、Agent extraction 链路（`pkg/api/doccollection/service.go:315-400`）

完整 LLM 调用框架已就位，PR2c AI auto-tag 直接复用：

```go
// 1. 从 skills 表查 workflow
db.Where("slug = ? AND target_type = ?", extractionType, models.SkillTargetDocument).First(&skill)

// 2. 调 LLM（DeepSeek）
result, llmErr := s.llm.Complete(ctx, generationruntime.CompletionRequest{
    Model:        model,
    SystemPrompt: skill.Prompt,
    UserPrompt:   fmt.Sprintf("文档标题：%s\n\n文档正文：\n%s", doc.Title, body),
})

// 3. 写回 attachments JSONB
dict[extractionType] = content
db.Model(&Document{}).Update("attachments", string(encoded))
```

LLM 不可用时 `generateExtractionStub` 兜底（446-482）。PR2c auto-tag 与此不同：**不应该写 stub tag**（污染数据），直接返 error 让用户重试。

现有 3 个 skill（`internal/bootstrap/seed_skills.go`）：structure / format / reasoning（target_type='document'）。PR2c 加第 4 个：`auto_tag`。

## 五、前端组件复用清单

| 组件 | 路径 | PR2 用途 |
|---|---|---|
| `dropdown-menu` | `web/app/src/components/ui/dropdown-menu.tsx` | PR2b：DocCard 右上替换 hover Trash |
| `dialog` | `web/app/src/components/ui/dialog.tsx` | PR2b：TagManagerDialog 基础（无 Drawer 用 Dialog 替代） |
| `tooltip` | `web/app/src/components/ui/tooltip.tsx` | PR1 已用，PR2 继续 |
| `DocSideModules` | `web/app/src/components/doc-collection/DocSideModules.tsx` | PR2c：加第 5 module 入口 |
| `tagColor()` / `coverGradient()` | `web/app/src/lib/tag-color.ts`（PR1 新增） | PR2b：metadata.color 为空时 fallback hash |

参考用例：`web/app/src/app/(dashboard)/codesets/[id]/space/_components/sidebar/SpaceTreeNode.tsx` 是 DropdownMenu 完整应用。

## 六、前端 detail 页结构（`/doc-collections/[documentId]/page.tsx`）

- 顶栏：返回 / 阅读↔编辑模式切换 / 保存状态
- 标题：可编辑输入
- TagInput：标签编辑（自动 saveMutation）
- 主体二栏：MarkdownView/MarkdownSourceEditor + `<DocSideModules>` 右栏
- `<DocSideModules>` 当前 4 module：framework / structure / format / reasoning；每个 module 含「运行/重跑/清空」交互
- AI auto-tag 入口：加第 5 module，复用相同交互模板

## 七、不动的边界

- `documents.tags` 仍 jsonb string[]（PR1 兼容）
- LLM provider（DeepSeek）不动
- SSE 协议不动
- 现有 3 个 extraction skill 不动
- 不引入新 npm 依赖

## 八、PR2 新增点

| 类型 | 项 |
|---|---|
| Model | TagMetadata（新表）；Document.IsPinned（加字段） |
| Service | UpdateTag / DeleteTag / MergeTags / PinDocument / RunAutoTag |
| Handler endpoints | PATCH/DELETE /tags/:name；POST /tags/merge；POST /documents/:id/pin；POST /documents/:id/auto-tag |
| Skill seed | auto_tag |
| 前端组件 | TagManagerDialog（新）；DocCardDropdown（重写 DocCard 右上）；DocListItem（新，紧凑视图） |
| 前端 state | listView: 'grid' \| 'list'（localStorage） |
