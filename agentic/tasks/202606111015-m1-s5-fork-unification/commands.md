| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M && pwd && rg -n "forked_from_document_id\|forked_from_revision_id\|forked_from_diagram_set_id\|forked_from_template_id\|forked_from\\b\|ForkedFromDocumentID\|ForkedFromRevisionID\|ForkedFromDiagramSetID\|ForkedFromTemplateID\|ForkedFrom\\b" internal pkg tests assetcore docs --glob '*.go' --glob '*.sql' --glob '*.md'` | 初始盘点旧 fork 字段与任务时间 | 失败：`assetcore` 根目录不存在；仍输出主要匹配 |
| 2 | `sed -n '1,260p' docs/adr/0019-unified-asset-core.md` | 读取 ADR 0019 目标形态和 S5 要求 | 成功 |
| 3 | `rg --files assetcore internal pkg tests \| sed -n '1,220p'` | 定位文件 | 失败：`assetcore` 根目录不存在 |
| 4 | `rg -n "step0[1-5]\|Order\\s*[:=]\\s*[1-5]\|assetcore\|UnifiedAsset\|Migrate.*Asset\|Step" internal agentic docs --glob '*.go' --glob '*.md'` | 定位实际 assetcore 迁移包与前序任务 | 成功，输出较长 |
| 5 | `find agentic/tasks -maxdepth 2 -type f \| sort \| tail -80` | 查看近期任务文档惯例 | 成功 |
| 6 | `ls -la && find internal -maxdepth 3 -type f -iname '*asset*' -o -iname '*step*'` | 确认仓库结构与 assetcore 文件 | 成功 |
| 7 | `mkdir -p agentic/tasks/202606111015-m1-s5-fork-unification` | 创建本任务目录 | 成功 |
| 8 | `apply_patch` | 创建 01/02/03/commands 文档 | 成功 |
| 9 | `sed` / `rg` 多次读取 `internal/bootstrap/assetcore`、模型、fork service、Routine service、handler、测试 | 现状分析与实现定位 | 成功 |
| 10 | `apply_patch` | 新增 `pkg/api/forkguard`、step06 迁移、模型字段、fork 行为改造、Routine fork、CopySkill 血缘、相关测试 | 成功；中途一次大补丁因 handler 上下文不匹配失败，已拆小补丁重试 |
| 11 | `perl -pi ...` | 批量替换测试夹具旧 fork 列名为新列名 | 成功 |
| 12 | `gofmt -w ...` | 格式化改动 Go 文件 | 成功 |
| 13 | `GOCACHE=/tmp/go-build go test ./internal/bootstrap/assetcore/... ./pkg/api/diagramset/... ./pkg/api/doccollection/... ./pkg/api/doccreation/... ./pkg/api/diagramparadigm/... ./pkg/agent/... ./pkg/routine/...` | 相关包测试 | 首次失败：Routine 解引用、SQLite DDL、forkguard UUID 扫描、测试 DDL 缺列；修复后通过 |
| 14 | `gofmt -w ... && GOCACHE=/tmp/go-build go test ./pkg/api/doccollection/...` | 验证 Document fork 幂等修复 | 通过 |
| 15 | `grep -rn "forked_from_document_id\\|forked_from_diagram_set_id\\|forked_from_template_id\\|ForkedFromDocumentID\\|ForkedFromDiagramSetID\\|ForkedFromTemplateID" --include='*.go' .` | 用户指定旧字段残留检查 | 无匹配，退出码 1 |
| 16 | `grep -rn "forked_from_revision_id\\|ForkedFromRevisionID" --include='*.go' .` | 额外检查 Document revision 旧字段残留 | 无匹配，退出码 1 |
| 17 | `grep -rn "json:\\\"forked_from,omitempty\\\"\\|column:forked_from\\|ForkedFrom[[:space:]]" --include='*.go' internal pkg tests` | Routine 旧字段形态检查 | 无匹配，退出码 1 |
| 18 | `GOCACHE=/tmp/go-build go build ./... && GOCACHE=/tmp/go-build go test ./...` | 用户要求全量验证 | 首次失败：`pkg/api/drawchat` 测试 DDL 缺 `published_version_id`；修复后通过 |
| 19 | `apply_patch` | 写入 `/tmp/m1-s5-report.md`、`04-verification.md`、`05-delivery.md`，更新命令记录 | 成功 |
