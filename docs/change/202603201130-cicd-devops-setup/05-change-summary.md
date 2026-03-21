# 修改说明

## 改了什么
为项目搭建完整的 CI/CD 流水线和 DevOps 基础设施。

## 新增文件

### GitHub Actions Workflows
| 文件 | 触发条件 | 功能 |
|------|---------|------|
| `.github/workflows/ci.yml` | PR / push to main | lint + test + build（Go + 前端）|
| `.github/workflows/docker-publish.yml` | push to main | 构建 Docker 镜像并推送到 ghcr.io |
| `.github/workflows/release.yml` | tag v* | 发布版本 + 创建 GitHub Release |
| `.github/workflows/security.yml` | 每周一 / PR | 安全漏洞扫描（go vet + govulncheck + npm audit + Trivy）|

### DevOps 配置
| 文件 | 功能 |
|------|------|
| `.github/dependabot.yml` | 自动依赖更新（Go、npm、Docker、GitHub Actions）|
| `.golangci.yml` | Go 静态分析配置（govet、errcheck、staticcheck 等）|

## 为什么这么做
- 项目无任何 CI/CD，所有测试和构建都是手动操作
- 缺乏代码质量门禁，bug 只能在部署后才发现
- 没有自动化的依赖更新和安全扫描
- 不符合企业级产品的开发管理标准

## 配置变更
无生产配置变更。所有变更仅涉及 CI/CD 和开发工具配置。

## 接口变更
无

## 数据变更
无

## 回滚预案
删除 `.github/` 目录和 `.golangci.yml` 文件即可。

## 已知限制
- Docker 镜像推送需要仓库对 `packages: write` 权限的支持
- golangci-lint 首次运行可能会报出需要修复的 lint 问题
- 私有仓库的 GitHub Actions 分钟数有限额
