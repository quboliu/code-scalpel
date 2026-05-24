# Claude PR2 独立方案

## A. tag schema → **A3 新建 tag_metadata 表**

```go
// internal/models/tag_metadata.go
type TagMetadata struct {
    Name        string    // PK, size:50
    Namespace   string    // 'user' | 'auto'，默认 'user'，size:20
    Color       string    // 'hsl(180 55% 92%)' 或 hex，nullable
    Description string    // 可选简介，text
    CreatedBy   uuid.UUID
    CreatedAt   time.Time
    UpdatedAt   time.Time
}
```

`documents.tags` 保持 `jsonb string[]` 不动。

`ListTags` 改 LEFT JOIN：

```sql
SELECT t.tag, COUNT(*) AS count, m.namespace, m.color
FROM (
    SELECT jsonb_array_elements_text(tags) AS tag
    FROM documents
    WHERE collection_id = ? AND is_archived = false
) t
LEFT JOIN tag_metadata m ON m.name = t.tag
GROUP BY t.tag, m.namespace, m.color
ORDER BY count DESC, tag ASC
```

新出现的 tag 自动按 namespace='user' 显示（metadata 行 null 时前端 fallback hash 配色）；用户在 Tag Manager 改 color 后 lazy upsert 一行 metadata。

**理由**：documents 零迁移压力（PR1 兼容），namespace/color 持久化，且 tag_metadata 可独立 DROP 不影响主数据。

## B. AI auto-tag → **B1 复用 extraction skill 框架**

新增 skill：
- slug = `auto_tag`
- target_type = `document`
- system prompt：
  ```
  请阅读以下文档，抽取 3-5 个核心主题 / 技术 / 概念标签。
  输出严格 JSON，无额外文字：{"tags": ["tag1", "tag2", ...]}
  规则：
  - 小写英文 / 中文短词
  - 避免与已有用户 tag 重复（已有 tag: {existing_tags}）
  - 避免过宽（如 "技术"）或过窄（如 "react-18.2"）
  ```

service.RunAutoTag(docID)：
1. 调用 LLM（复用 generationruntime 链路）
2. JSON parse → `[]string`
3. 与现有 `documents.tags` 合并（去重，保留 user tags 在前）
4. 写回 `documents.tags`
5. 对每个新增 auto tag upsert 一行 `tag_metadata(name, namespace='auto')`

入口：DocSideModules 第 5 个 module 「AI Tag」，与 structure/format/reasoning 并列；UI 与「运行/重跑/清空」交互完全一致。

LLM 不可用时降级：不写 stub tag（避免污染数据），返回 error event。

**理由**：复用现有 LLM 调用 + skill 表 + DocSideModules 交互模板，工程量最小，与现有产品语言一致。

## C. UI 入口

| 功能 | 入口位置 | 控件 |
|---|---|---|
| AI auto-tag | DocSideModules 第 5 module | ModuleCard「运行/重跑/清空」 |
| 标签管理 Dialog | 列表页 tag bar 旁齿轮 icon | `<Settings size=12>` |
| Pin | DocCard 左上角 + Drop menu「置顶」 | 常驻金色 Pin / hover Pin icon |
| Archive | DropdownMenu「归档」 | 软删除（is_archived=true）已存在，UI 入口 |
| 删除 | DropdownMenu「删除」 | 替换原 hover Trash |
| Grid/List 切换 | tool bar 右侧 toggle | `<LayoutGrid/>` / `<List/>` icon switch，localStorage 持久 |

DocCard 右上从「hover Trash」改为「常驻 MoreVertical (⋮)」，点击弹 DropdownMenu。

## D. PR2 拆分

| 子 commit | 范围 | 工作量 | 验证 |
|---|---|---|---|
| **PR2a (后端)** | model + AutoMigrate: TagMetadata + Document.IsPinned；service.ListTags 改 LEFT JOIN；新 endpoint：PATCH /tags/:name（rename + recolor + describe）、DELETE /tags/:name、POST /tags/merge（合并 a→b）、POST /documents/:id/pin（切换） | 3h | go test + curl |
| **PR2b (前端基础)** | TagPill 接 metadata.color（无则 fallback hash）；新组件 TagManagerDialog；DocCard MoreVertical DropdownMenu（置顶/归档/删除）；Pin UI（常驻金色 / hover 灰色 + 排序逻辑） | 3h | tsc + vitest + 浏览器 |
| **PR2c (AI auto-tag)** | seed_skills.go 加 `auto_tag` skill；service.RunAutoTag(docID)；DocSideModules 第 5 module；前端 detail 页透传 | 3h | go test + 用户浏览器 |
| **PR2d (Grid/List)** | tool bar 加 LayoutGrid/List switcher；DocCardList 紧凑版（无 Hero 高度低）；localStorage 持久 | 1.5h | 浏览器 |

总 10.5h。

**每个 commit 都独立 docker rebuild + 部署，用户阶段性验。**

## E. 风险评估（DB schema 变更属 P 级）

| 项 | 风险 | 评估 | 缓解 |
|---|---|---|---|
| `tag_metadata` 新表 | 全新表零冲突 | 低 | 回滚 = DROP TABLE，不影响 documents |
| `documents.is_pinned` 加字段 | GORM 自动 NULL/false | 低 | 回滚 = 删字段，老数据保留；可仅前端不再读 |
| ListTags LEFT JOIN | JOIN 失败导致 tag bar 空 | 中 | 单测覆盖；后端兜底空 metadata 时返 namespace='user'+color=null |
| PATCH/DELETE /tags/:name | 用户合并/重命名后无法撤销 | 中 | UI 二次确认；记 operation 日志（PR2.5） |
| AI auto-tag 误判生成奇怪 tag | LLM 偶发 | 低 | namespace='auto' 标记 + Tag Manager 一键删；用户可禁用此 module |
| Pin/View 状态 localStorage | 重装会丢 | 极低 | README 说明 |
| 并发 tag 改名 race | 同时两个客户端改同 tag | 极低 | 数据库唯一约束 + 后端 transaction |

**灰度建议**：本地 staging 环境跑 PR2a + 2b 一周观察 → 部署 PR2c（AI 调用要监 token 用量）→ 再 PR2d。

## 给用户的最少决断点

| # | 问题 | 推荐 |
|---|---|---|
| 1 | tag schema：A1 前端约定 / A2 jsonb 对象 / **A3 新建 tag_metadata** | A3（零迁移压力 + 持久化） |
| 2 | AI auto-tag：**B1 复用 skill** / B2 独立 endpoint / B3 批量 indexer | B1（复用最大化 + 工程量最小） |
| 3 | 节奏：4 个 commit 一波到底（本 session 全做完，每 commit 部署）/ 分 2 段串行（先 2a+2b，验后再 2c+2d） | 看用户精力 |
