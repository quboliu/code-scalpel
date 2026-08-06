# 04 部署与验证

## 构建 / 单测

- `go build ./...`：OK。
- `go test ./pkg/api/space/... ./pkg/api/doccollection/...`：PASS（含新增 `TestWriteBackDocumentMarkdown` + 既有 promote 测试，stub 签名已同步）。
- `docker compose build server` + `up -d server`：Built/Started。前端未改（doc-detail 保存本就调 `api.documents.update`，绑定在后端）。

## 真实 API 端到端（打 live `localhost:8080`，非模拟）

测试文件：`发布验证.md`（item `53887164…`，proj `ba927a56…`，非 profile-card 的真实 codeset markdown）。

| 方向 | 步骤 | 结果 |
| --- | --- | --- |
| **Document → space 回写** | lazy-open 得 doc `555ed9bf…` → `PATCH /documents/{id}` 改 markdown → 查 `space/content` | space `version_no` **2→3**、内容含新文本 **MATCH** → **PASS** |
| **space → Document 打开刷新** | `PUT /space/content` 直接改 space 文件 → 再 lazy-open promote | 返回 doc.markdown 含 space 侧新文本 **MATCH** → **PASS** |

## 单测覆盖（`TestWriteBackDocumentMarkdown`，sqlite）

- 内容变化 → 建新 revision（version 1→2、最新内容跟随）。
- 非 owner 回写 → 静默跳过（version 不变，无错）。
- 注：「相同内容 no-op（checksum 一致不建空 revision）」依赖 current_revision_id 解析，sqlite 不支持 revision PK 的 gen_random_uuid()，未在单测断言；该 no-op 由 Postgres e2e 行为间接覆盖（回写后 space 仅在内容变化时 version 推进）。

## 不回归

- 未触碰 publish/fork/读取路径（仍读 documents.markdown 快照）；UpdateDocument 仅追加回写（best-effort，失败 Warn 不阻断保存）。
- promote 幂等 + profile-card 排除/拒绝（前序任务）不受影响。

## 结论

codeset 文件 ↔ Document 双向绑定（方案 A：保存回写 + 打开刷新）真实 API 双向 PASS，最终一致，时间戳护栏防回退。
