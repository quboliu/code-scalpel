# 03 方案设计 — attachments jsonb 懒解析缓存（hash 分桶 LRU-2）

## 候选方案对比

| 方案 | 说明 | 结论 |
| --- | --- | --- |
| A. 新表 document_preview_cache | 独立表 + 迁移 | 否：升 P 级、为一个 kv 场景建表过重 |
| B. 编辑时主动清缓存 | 在所有写 markdown 的路径挂钩清理 | 否：写路径多（doc-creation apply / studio 保存 / PATCH / publish），漏一条就脏读 |
| C. **attachments jsonb + content_hash 懒失效（选定）** | 缓存自带内容指纹，请求时对比，天然覆盖一切写路径 | ✅ 零迁移、零写路径侵入 |

## 最终方案

### 存储结构（`documents.attachments.preview_cache`）

```json
{
  "preview_cache": {
    "entries": [
      {
        "content_hash": "sha256 十六进制",
        "summary": "…",
        "summary_source": "llm | attachment | empty",
        "images": [ { "index":1, "url":"…", "alt":"…", "title":"…", "caption":"…", "description":"…", "description_source":"…" } ],
        "generated_at": "RFC3339"
      }
    ]
  }
}
```

- **hash 输入**：`title + "\x00" + markdown`（title 参与 LLM prompt，变更同样失效）。
- **entries 为容量 2 的 LRU**：live 与 published snapshot 两个内容版本各占一条，互不打架；编辑后旧 live 条目自然被挤出。命中即前移，写回插头部后截断到 2。

### 读路径（GetDocumentPreview 改造）

1. `GetDocument` 取 doc（可见性逻辑不动）。
2. 算 `contentHash`；在 `attachments.preview_cache.entries` 中找 hash 匹配条目。
3. **命中**：`summaryFromAttachments` 非空则覆盖 summary（手工摘要永远最高优先），images 取缓存，`cached=true` 返回；同时若条目不在头部，异步前移（可省：容量 2 前移收益小，v1 直接省略前移写，减少写放大）。
4. **miss**：走现有现算逻辑 → 满足写回条件则 `PatchDocumentAttachments` 写回（插头部、截断 2）→ `cached=false` 返回。

### 写回条件（防劣质产物钉死）

- summary source ∈ {`llm`, `attachment`, `empty`}；`heuristic`（LLM 失败/不可用的降级产物）**不写回**，LLM 恢复后自动升级。
- `enrichDocumentPreviewImages` 改为返回 `ok bool`：有补全目标但 LLM 失败 → `ok=false` → 不写回。
- 序列化后 preview_cache 超 256KB 不写回（防呆护栏）。

### 契约变更

- `DocumentPreviewResponse` 新增 `cached bool`（向后兼容；前端忽略未知字段，无需改动）。preview 端点不在 openapi.yaml，无 drift。

### 并发与一致性

- 写回走 `PatchDocumentAttachments`（jsonb `||` key 级原子合并，ADR 0010），只覆写 `preview_cache` 键，与其它 attachments 写入者互不覆盖。
- 两请求并发 miss：各自算、后写胜——结果都是同 hash 的合法摘要，无害（不做 singleflight，见 01 非目标）。
- 写回失败仅 `slog.Warn`，不影响响应（缓存是优化不是功能）。

## 实施切片

1. **切片 1（纯逻辑）**：`preview_cache.go` 新文件——hash 计算、entries 解析/命中/插入截断、写回条件判定 + 单测（stub CompletionProvider 走 service 级命中/miss/失效/优先级/不缓存 heuristic/LRU-2）。
2. **切片 2（接线）**：GetDocumentPreview 接读写路径；enrich 返回 ok；dto +cached。
3. **切片 3（验证）**：make gate → 部署 → 症状级三连打 + 编辑失效 + 手工摘要覆盖验证 → 04/05 文档。

## 回滚

单 commit revert 即回滚；已写入的 preview_cache 键为惰性数据，无读取者时零影响，可留存（或后续统一清理）。

## 验证方案

见 01 验收标准；症状级验证打真实 deployed 栈（:8080），前端走 :8000 实际路径确认预览秒开。
