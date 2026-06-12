# 交付总结

本任务已闭环修复 M2 dogfooding live 暴露的两个真实缺陷。

## 变更说明

### lexicon 轨 fail-closed

- `pkg/lexicon.GraphReader` 新增 `CountProjectNodes(ctx, projectID)`。
- `pkg/lexicon.Extractor.Extract` 在 `graph == nil` 时直接返回 `lexicon graph is not configured`。
- `Neo4jGraphReader.CountProjectNodes` 使用项目 `Entity` 节点计数判断图谱是否为空，不可达或查询失败直接向上返回 error。
- 当最终候选数为 0 且项目图谱节点数大于 0 时，返回诊断错误：包含 `graph_nodes=<n>` 与 `candidates=0`，提示检查 lexicon 过滤面或图查询。
- 当项目图谱节点数为 0 时，允许空候选、空术语册成功。

### diagram 轨 `.mmd` Space 写入

- `internal/models` 新增 `SpaceFileKindMermaid = "mermaid"`。
- `pkg/api/space.inferFileKind` 支持 `.mmd`，MIME 为 `text/vnd.mermaid; charset=utf-8`。
- `pkg/api/space.uploadContentForKind` 将 Mermaid 作为合法 UTF-8 文本资产处理。
- 没有修改 diagram 轨文件扩展名；既有 `architecture-overview.mmd` 写入路径保持原样。

## 测试覆盖

- 新增 nil graph fail 测试。
- 新增 Neo4j 不可达错误透传测试。
- 新增非空图零候选 fail 测试。
- 新增空图空册成功测试。
- 新增 `.mmd` file kind 和 UTF-8 文本上传覆盖。
- 保留并通过既有 markdown `.md` 相关测试，readme 写入路径未回归。

## 验证结果

- `GOCACHE=/tmp/codescalpel-gocache go test ./pkg/lexicon ./pkg/api/space`：通过。
- `GOCACHE=/tmp/codescalpel-gocache go build ./...`：通过。
- `GOCACHE=/tmp/codescalpel-gocache go test ./...`：通过。
- 临时调试日志扫描：无残留。

## 约束遵守

- 未运行 git。
- 未运行 docker。
- Go build/test 均使用 `/tmp/codescalpel-gocache`。
- 修复直击根因，没有通过改扩展名或吞错误 workaround。

## 闭环结论

已完成。lexicon 轨现在对图依赖 fail-closed，并能区分非空图零候选与真正空项目；Space 现在接受 `.mmd` Mermaid 源码作为合法文本资产，diagram 轨写入项目 Space 的根因拒绝已解除。
