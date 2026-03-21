# 方案设计

## 整体架构

```
触发条件              Workflow                    动作
──────────────────────────────────────────────────────────────
PR 创建/更新    →  ci.yml                 →  lint + test + build
main 合并       →  docker-publish.yml     →  构建 Docker 镜像 → 推送 ghcr.io
tag v*          →  release.yml            →  构建 → 创建 Release → 推送镜像
定时/PR         →  dependabot.yml         →  自动依赖更新 PR
定时            →  security.yml           →  依赖漏洞扫描
```

## Workflow 设计

### 1. CI 检查 (`.github/workflows/ci.yml`)
触发：PR 到 main、push 到 main

Jobs：
1. **go-lint**：golangci-lint 静态分析
2. **go-test**：单元测试 + 覆盖率上传
3. **go-build**：编译检查（server、worker、cli）
4. **frontend-check**：npm install → lint → test → build

### 2. Docker 镜像发布 (`.github/workflows/docker-publish.yml`)
触发：main 分支 push

Jobs：
1. 登录 ghcr.io
2. 构建 server、worker、frontend 镜像
3. 推送到 `ghcr.io/quboliu/code-scalpel-*`
4. Tag 格式：`main-<sha>`、`latest`

### 3. Release 发布 (`.github/workflows/release.yml`)
触发：tag `v*` push

Jobs：
1. 构建 Docker 镜像
2. 推送带版本号的镜像 tag
3. 使用 gh CLI 创建 GitHub Release

### 4. 安全扫描 (`.github/workflows/security.yml`)
触发：每周一、PR 到 main

Jobs：
1. `go vet` 检查
2. `govulncheck` 依赖漏洞扫描
3. `npm audit` 前端依赖扫描

## 配置文件

### `.golangci.yml`
- 启用关键 linter：govet、errcheck、staticcheck、unused、gosimple
- 排除测试文件的部分规则
- 设置合理的超时

### `.github/dependabot.yml`
- Go modules：每周检查
- npm：每周检查
- Docker：每月检查
- GitHub Actions：每月检查

## 变更点清单
1. `.github/workflows/ci.yml` — CI 检查
2. `.github/workflows/docker-publish.yml` — Docker 镜像发布
3. `.github/workflows/release.yml` — Release 发布
4. `.github/workflows/security.yml` — 安全扫描
5. `.github/dependabot.yml` — 依赖自动更新
6. `.golangci.yml` — 静态分析配置

## 回滚方案
删除 `.github/` 目录和 `.golangci.yml` 文件即可。
