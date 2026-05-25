# 部署与验证

## 文件创建检查
| 文件 | 大小 | 状态 |
|------|------|------|
| `.github/workflows/ci.yml` | 2257 bytes | ✅ |
| `.github/workflows/docker-publish.yml` | 1624 bytes | ✅ |
| `.github/workflows/release.yml` | 2971 bytes | ✅ |
| `.github/workflows/security.yml` | 1723 bytes | ✅ |
| `.github/dependabot.yml` | 936 bytes | ✅ |
| `.golangci.yml` | 1092 bytes | ✅ |

## YAML 语法验证
所有 6 个 YAML 文件均通过格式检查 ✅

## 代码质量检查
- `go vet ./pkg/... ./internal/...`：无任何问题 ✅

## Workflow 逻辑验证

### ci.yml
- 触发条件：PR 到 main、push 到 main ✅
- Jobs：go-lint、go-test、go-build、frontend-check ✅
- 使用 `go-version-file: go.mod` 自动匹配 Go 版本 ✅
- 使用 `actions/cache` via setup-go 缓存依赖 ✅

### docker-publish.yml
- 触发条件：push 到 main ✅
- 使用 matrix strategy 构建 3 个镜像 ✅
- Tag 格式：`main-<sha>` + `latest` ✅
- 使用 BuildKit 缓存 (`cache-from/to: type=gha`) ✅

### release.yml
- 触发条件：tag `v*` ✅
- 构建 + 推送版本号 tag 的镜像 ✅
- 自动生成 release notes ✅
- 使用 `gh release create` ✅

### security.yml
- 定时：每周一 08:00 UTC ✅
- 也在 PR 时触发 ✅
- Jobs：go vet、govulncheck、npm audit、Trivy 扫描 ✅

### dependabot.yml
- 4 个生态系统：gomod、npm、docker、github-actions ✅
- 合理的更新频率 ✅

### .golangci.yml
- 启用核心 linter：govet、errcheck、staticcheck、unused 等 ✅
- 排除测试文件的过严规则 ✅
- 排除非代码目录 ✅
