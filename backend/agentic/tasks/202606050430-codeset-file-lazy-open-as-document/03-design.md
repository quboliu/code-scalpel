# 03 方案设计

## 后端

1. `CreateFromSpaceFile` 改幂等 get-or-create：先查
   `source_space_item_id = ? AND created_by = ? AND is_archived = false`，命中（按 created_at 升序取最早）直接返回；`ErrRecordNotFound` 才继续建。其它错误透传。
2. `DocumentResponse` 增 `SourceSpaceItemID *string json:"source_space_item_id,omitempty"`；`ToDocumentResponse` 映射（nil 安全）。

## 前端

1. `DocumentItem` 增 `source_space_item_id?: string | null`。
2. feed：codeset 分支前算 `promotedSourceIds = Set(allDocuments.source_space_item_id)`，`spaceMarkdownFiles.filter(f => !promotedSourceIds.has(f.id))`。
3. `promoteMutation` → 重命名 `openCodesetMutation`：成功 invalidate(doc-flat + space-my-files-markdown) + 跳 `/doc-collections/{doc.id}`，去掉成功 toast（点开即原生感）。
4. codeset 卡 `onOpen = () => openCodesetMutation.mutate(file.id)`；删独立「提升」按钮与 onPromote/promoting → 改 `opening`（按钮 disabled 防抖；幂等兜底双击）。CodesetFileCard/Row 同步。
5. 清理：删 onOpen 跳 space 路径；删现已无用的 TagPill / clearTags（之前 facet 改造遗留）。

## 兼容性 / 回滚（P 级附加）

- **风险评估**：DocumentResponse 增字段为 **additive**，旧前端忽略该字段，向后兼容。promote 由「每次建副本」改「幂等去重」——行为更安全（消除重复），唯一语义变化：重复 promote 不再产生多份。无破坏性。
- **回滚方案**：`git revert` 本 commit；前端/后端镜像回滚上一 tag。字段移除不影响存量数据（列早已存在）。
- **灰度**：本机单栈，直接全量；生产可先发后端（兼容）再发前端。
- **监控观察点**：promote 接口 5xx 率；documents 表是否仍出现同 source_space_item_id 多行（应停止增长）；doc 详情页打开成功率。

## 验证

- 真实 API：同 item 连续 promote 同 doc id；GET document 含 source + markdown。
- live：点 codeset 卡跳文档详情且有预览；已接入文件 feed 去重；console error=0。
- go build ./... / tsc / next build 通过。
