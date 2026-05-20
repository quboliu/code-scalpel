# 命令与工具记录

## 文档信息

- Task ID: 202605200627-fix-stale-template-refs
- 日期: 2026-05-20

## 命令记录

| # | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | `curl /files/tree`、`/observability/overview` | 取真实 HTTP（500） | ✅ 取证 |
| 2 | `docker logs codescalpel-server` | 找服务端错误 | ⚠️ 错误被吞，无根因 |
| 3 | 读 `observability/service.go GetOverview` → `collectGenerationData` | 定位 | ✅ `.Preload("Template")` |
| 4 | `grep -rn 'Preload("Template")'` | 全库残留排查 | ✅ 仅 observability:412 |
| 5 | Edit `observability/service.go` | `.Preload("Template")` → `.Preload("DiagramSet")` | ✅ |
| 6 | Edit `files/handler.go` | 加未映射错误日志 | ✅ |
| 7 | `docker compose build server` + 重启 | 取 files 真实错误 | ✅ `zip: not a valid zip file` |
| 8 | `docker exec minio cat xl.meta` | 查 source.zip 内容 | ⚠️ 内容是 `host-access-test` |
| 9 | `git clone gin` + zip + presigned PUT + upload-complete | 重新上传真实 gin zip | ✅ |
| 10 | `curl /files/tree` | 验证修复 | ✅ 200，130 文件 |
| 11 | `grep -rnE 'Preload."Template\|template_id'` | 预防性排查 | ⚠️ 发现 tools/generation.go 半迁移 |
| 12 | Edit `pkg/agent/tools/generation.go` | Parameters/Validate 对齐 diagram_set_* | ✅ |
| 13 | `go build ./...` + `docker compose build server` + 重启 | 收口 | ✅ |
| 14 | `curl` 复测 4 端点 | 症状级验证 | ✅ 全 200 |

## 失败 / 学到的

1. **验证「跨机预签名上传」时覆盖了真实数据**
   - 任务 202605200029 验证宿主机能否 PUT 时，对一个**真实 gin 项目**的
     upload-url 做了 PUT 测试。upload-url 指向该项目的 `source.zip`，
     17 字节测试文件覆盖了真实 gin zip，导致后续「文件」功能 500。
   - 教训：验证「上传是否可达」绝不能 PUT 到真实业务对象的 key。应
     新建一次性临时项目、或只验证 presign 接口返回 200 而不真正 PUT，
     或 PUT 后立即恢复。破坏性验证必须用一次性资源。

2. **错误被 `fmt.Errorf` + 通用 handler 吞掉时，先加日志再继续**
   - observability / files 的 500 都把根因吞成通用消息。在 handler 未映射
     分支加 `slog.Error` 打出真实 error，是定位的关键一步 —— 这也是
     「日志写在症状被看到的那一层」的实践。
