# 05 交付总结与闭环

## 任务

把 codeset 文件 ↔ 接入 Document 从「单向复制」升级为「双向绑定」。用户选定方案 A：Document 保存回写 space + 打开刷新（最终一致，明确排除实时协同）。

## 变更

**后端**
- `pkg/api/space/service.go`：新增 `WriteBackDocumentMarkdown(ctx, spaceItemID, userID, markdown, summary)`（复用 createRevision/CAS/版本链；checksum 一致 no-op；非 owner/非 markdown 静默跳过；失效 tree 缓存）。`DocCollectionPromoter.CreateFromSpaceFile` 接口加 `spaceUpdatedAt`；`PromoteFile` 传 `item.UpdatedAt`。
- `pkg/api/doccollection/service.go`：新增 `SpaceWriteBacker` 接口 + 字段 + `WithSpaceWriteBacker`；`UpdateDocument` 改 markdown 且 source 非空时回写（best-effort，失败 Warn）；`CreateFromSpaceFile` 加 `spaceUpdatedAt`，get-or-create 命中时「space 比 doc 新且内容不同」才用 space 刷新 doc（时间戳护栏防回退）。
- `pkg/api/router.go`：`docCollectionService.WithSpaceWriteBacker(spaceService)` 反向注入。
- 测试：`service_promote_test.go` stub 同步签名；新增 `service_writeback_test.go`。

**前端**：无改动（doc-detail 保存沿用 `api.documents.update`）。

## 闭环验收

- ✅ 真实 API：Document 改 markdown 保存 → space `version_no` 2→3 + 内容同步；直接改 space → 重开 doc 刷新跟上（双向 PASS）。
- ✅ go build + 单测（space/doccollection）全绿。
- ✅ 不回归 publish/fork；回写 best-effort 不阻断保存。

## 边界 / follow-up

- 非实时：双向最终一致（保存回写 / 打开刷新），非 websocket 协同。
- 冲突：同 owner 串行无冲突；并发极端退化为后写覆盖 + 版本链留痕。如需强冲突检测可后续上 base_revision 透传 / binding 表（方案 C）。
- 回写 best-effort 失败仅 Warn；若要强一致可改为失败即报错（权衡：space 临时不可用会阻断 doc 保存）。

## 状态

已闭环。codeset ↔ Document 真双向绑定（方案 A）上线并真实验证。
