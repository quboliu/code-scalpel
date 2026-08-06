# 03 方案设计 —— 方案 A：回写 + 打开刷新（用户选定）

## 总体

接入的 Document 仍存自己的 markdown（不动数据模型/发布/fork），但与来源 space 文件**双向最终一致**：
- **Document → space（保存时回写）**：`UpdateDocument` 成功后，若 `SourceSpaceItemID` 非空且 markdown 变化，把新 markdown 作为 space 文件的新 revision 写回。
- **space → Document（打开时刷新）**：lazy-open 的 get-or-create 命中既有 Document 时，若 space 当前内容比 Document 新且不同，用 space 内容刷新 Document。

## 后端改动

### 1. space service —— 暴露回写能力
新增 `WriteBackDocumentMarkdown(ctx, spaceItemID, userID, markdown, summary) error`：
- 按 id + `owner_id==userID` 载 `ProjectSpaceItem`；非 markdown / 不存在 → 返回 nil（链接可能失效，best-effort 跳过）。
- 当前内容 == markdown → no-op。
- 否则复用 `createRevision`（CAS/版本链/parent）+ 更新 item `current_revision_id/storage_backend/subtree_version/updated_at` + 失效 tree 缓存。
- 为复用，把 UpdateContent 里「createRevision + item 更新 + 缓存失效」抽成内部 `applyRevision(ctx, tx, item, content, summary)`，UpdateContent 与 WriteBack 共用。

### 2. doccollection service —— 保存回写 + 打开刷新
- struct 加 `spaceWriteBacker`（接口 `{ WriteBackDocumentMarkdown(...) }`）+ setter，main.go 用 space service 注入（与现有 space.docPromoter 反向，二者均构造后 setter 注入，避免循环）。
- `UpdateDocument`：取旧 markdown；UPDATE 成功后若 `doc.SourceSpaceItemID!=nil && markdown 变化` → 调 `spaceWriteBacker.WriteBackDocumentMarkdown(...)`。**best-effort**：失败 slog.Warn 不阻断保存（最终靠打开刷新或下次保存收敛）。
- `CreateFromSpaceFile`：签名加 `spaceUpdatedAt time.Time`；get-or-create 命中时，若 `spaceUpdatedAt > existing.UpdatedAt && markdown != existing.Markdown` → 刷新 existing.Markdown/word_count（防止把比 space 更新的 doc 改动回退）。
- `PromoteFile`：把读到的 revision `CreatedAt` 一并传给 CreateFromSpaceFile。

## 冲突 / 安全

- 时间戳护栏：打开刷新只在 space 更新时间晚于 doc 时生效 → 不覆盖「已编辑但回写滞后」的 doc。
- 回写复用 space 既有乐观锁能力（base=当前 current_revision_id）；同一 owner 串行编辑无冲突；并发极端情况退化为后写覆盖 + 版本链留痕（可回溯）。
- 不动 publish/fork：它们仍读 documents.markdown 快照。

## 兼容 / 回滚（P 级）

- 加法为主：新增 space 方法 + doccollection 一个注入字段 + UpdateDocument/CreateFromSpaceFile 增量逻辑。无新表、无 schema 变更。
- 回滚：`git revert` + 镜像回滚；不产生不可逆数据结构变化（回写产生的是正常 space revision，保留无害）。
- 监控：回写失败 Warn 计数；space 文件 version_no 是否随 doc 编辑推进；打开刷新命中率。

## 验证

go build；真实 API：① 改 Document markdown 保存 → 对应 space `current_revision_id`/version_no 推进、`space/content` 内容一致；② 直接改 space 文件 → 再 lazy-open → Document markdown 跟上；③ 不回归发布/fork。live 症状级 + console error=0。
