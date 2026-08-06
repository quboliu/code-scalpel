# 方案设计

## 候选方案

### 方案 A：只在 worker 发现 Neo4j nil 时禁用 lexicon handler

- 优点：改动小。
- 缺点：只覆盖未配置，不覆盖 Neo4j 不可达和非空图零候选；且把 lexicon fail-closed 纪律分散到 worker。
- 结论：不采用。

### 方案 B：在 `pkg/lexicon` 抽取边界 fail-closed

- 优点：根因在抽取语义，所有调用方统一受保护；可覆盖未配置、不可达、非空图零候选。
- 缺点：需要扩展 `GraphReader` 接口并更新 fake。
- 结论：采用。

### 方案 C：diagram 轨把 `.mmd` 改成 `.md`

- 优点：绕过当前 Space 白名单。
- 缺点：违反用户要求，也丢失 Mermaid 源码资产类型。
- 结论：不采用。

### 方案 D：Space 原生支持 Mermaid `.mmd`

- 优点：修正内容模型，Mermaid 源码本来就是合法 UTF-8 文本资产；不影响 `.md`。
- 缺点：新增一个 file kind 常量和测试断言。
- 结论：采用。

## 最终方案

1. 扩展 `lexicon.GraphReader`：
   - 保留 `ListSymbolCandidates(ctx, projectID, limit)`。
   - 新增 `CountProjectNodes(ctx, projectID)`，返回项目图谱节点数。
2. `Extractor.Extract` 调整为 fail-closed：
   - `graph == nil` 时返回 `lexicon graph is not configured`。
   - 先调用 `CountProjectNodes`，不可达或查询失败直接返回错误。
   - 再调用 `ListSymbolCandidates`。
   - 合并 README 候选后，如果最终候选数为 0 且节点数大于 0，则返回带诊断的错误。
   - 节点数为 0 时允许空候选成功。
3. `Neo4jGraphReader` 实现 `CountProjectNodes`：
   - 以 `MATCH (n:Entity {project_id: $projectId}) WHERE NOT n:Deleted RETURN count(n)` 计数。
   - 保持不可达错误向上返回。
4. Space 支持 `.mmd`：
   - 在 `internal/models` 增加 `SpaceFileKindMermaid = "mermaid"`。
   - `inferFileKind` 对 `.mmd` 返回 `mermaid` 与 `text/vnd.mermaid; charset=utf-8`。
   - `uploadContentForKind` 将 Mermaid 视为 UTF-8 文本资产。
5. 单测：
   - `pkg/lexicon` 新增 nil graph、非空图零候选、空图空册成功。
   - 更新 fake graph 支持节点计数和错误注入。
   - `pkg/api/space` 覆盖 `.mmd` 推断与文本写入。

## 实施切片

1. 写 lexicon 失败测试，确认当前行为会失败。
2. 写 Space `.mmd` 测试，确认当前行为会失败。
3. 实现 lexicon fail-closed 和 Neo4j 节点计数。
4. 实现 Space Mermaid 文件类型支持。
5. 运行定向测试。
6. 运行全量 `go build ./...` 与 `go test ./...`。
7. 写 `04-verification.md`、`05-delivery.md` 和 `/tmp/m2-fix-report.md`。

## 回滚方案

- 如果新增 fail-closed 造成误杀，可回滚 `GraphReader.CountProjectNodes` 相关改动；但这会恢复静默空术语册风险。
- 如果 `.mmd` 支持造成 Space 分类问题，可回滚 Mermaid file kind；但 diagram 轨 Space 写入会再次失败。

## 验证方案

- `GOCACHE=/tmp/codescalpel-gocache go test ./pkg/lexicon ./pkg/api/space`
- `GOCACHE=/tmp/codescalpel-gocache go build ./...`
- `GOCACHE=/tmp/codescalpel-gocache go test ./...`
