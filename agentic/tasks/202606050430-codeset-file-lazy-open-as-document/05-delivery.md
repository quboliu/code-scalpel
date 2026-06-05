# 05 交付总结与闭环

## 任务

用户：不管哪里来的文档都要统一接入 `/doc-collections/{id}` 文档体验（codeset 文件点开没预览）。选定「点开即懒接入为文档（幂等 get-or-create）」。

## 变更

**后端**
- `pkg/api/doccollection/service.go:CreateFromSpaceFile`：改幂等 get-or-create（按 source_space_item_id + created_by + 未归档去重命中即返回）。
- `pkg/api/doccollection/dto.go`：`DocumentResponse` 增 `source_space_item_id`（additive），`ToDocumentResponse` 映射。

**前端（`doc-collections/page.tsx` + `lib/api.ts`）**
- `DocumentItem` 增 `source_space_item_id`。
- feed：用 `source_space_item_id` 集合对已接入 codeset 文件去重。
- `promoteMutation`→`openCodesetMutation`：点开跳 `/doc-collections/{id}`（无成功 toast）。
- codeset 卡 `onOpen` 改懒接入；删独立「提升」按钮、`onPromote/promoting`→`opening`（disabled 防抖）。
- 清理 facet 改造遗留死代码 TagPill / clearTags。

## 闭环验收

- ✅ 真实 API：同 item 连续 promote 同一 doc（幂等无重复）；DocumentResponse 含 source_space_item_id；doc GET 有 markdown。
- ✅ live：点 codeset 卡 → `/doc-collections/{uuid}` 统一详情页 + 预览（截图含 Read/Edit/标签/AI/MODULES）；已接入文件 feed 去重。
- ✅ go build ./... / tsc / next build 通过；console error=0。

## 风险/回滚（P 级）

字段 additive 向后兼容；promote 行为由「每次建副本」改「幂等」更安全。`git revert` + 镜像回滚可恢复；存量列早已存在不受影响。监控：promote 5xx、同 source 多行是否停增、详情页打开成功率。

## 说明 / follow-up

- 现为「复制接入」语义：接入后编辑的是 Document，不回写 codeset 原文件。双向实时绑定属 Phase C2+，另立。
- 验证过程实际接入了 admin 的 2 个样例文件（0be0a95e / 15ce5176）为真实文档，符合预期行为。

## 状态

已闭环。
