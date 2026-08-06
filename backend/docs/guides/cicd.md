# Code Scalpel CI/CD 与 DevOps 基础设施指南

> 本文档全面介绍 Code Scalpel 项目的 CI/CD 流水线和 DevOps 基础设施的设计原理、搭建过程和使用方式。

---

## 目录

1. [整体架构](#1-整体架构)
2. [设计原则](#2-设计原则)
3. [CI 持续集成](#3-ci-持续集成)
4. [CD 持续交付 — Docker 镜像发布](#4-cd-持续交付--docker-镜像发布)
5. [Release 版本发布](#5-release-版本发布)
6. [安全扫描](#6-安全扫描)
7. [依赖自动更新 — Dependabot](#7-依赖自动更新--dependabot)
8. [代码质量 — golangci-lint](#8-代码质量--golangci-lint)
9. [测试体系](#9-测试体系)
10. [文件清单与职责](#10-文件清单与职责)
11. [日常操作手册](#11-日常操作手册)
12. [搭建过程记录](#12-搭建过程记录)
13. [后续演进建议](#13-后续演进建议)

---

## 1. 整体架构

整个 DevOps 基础设施围绕 **GitHub Actions** 构建，覆盖从代码提交到生产镜像的全生命周期：

```
开发者本地                    GitHub 平台                         容器注册表
──────────────────────────────────────────────────────────────────────────────

   创建分支
   编写代码
   本地测试 (make test-unit)
       │
       ▼
   推送分支 ──────────────▶  创建 PR
   创建 PR                      │
                                ├──▶ ci.yml ──────────────────▶ 4 个并行 Job
                                │      ├── Go Lint (golangci-lint)
                                │      ├── Go Test (单元测试 + 覆盖率)
                                │      ├── Go Build (编译 server/worker/cli)
                                │      └── Frontend Check (lint + test + build)
                                │
                                ├──▶ security.yml ────────────▶ 安全检查
                                │      ├── go vet
                                │      ├── govulncheck (Go 漏洞扫描)
                                │      └── npm audit (前端漏洞扫描)
                                │
                         全部通过 ✅
                                │
                                ▼
   Code Review ◀──────── PR 准备就绪
   合并到 main ──────────────▶ main 分支 push
                                │
                                ├──▶ ci.yml (再次运行)
                                │
                                └──▶ docker-publish.yml ──────▶ ghcr.io
                                       ├── server:latest
                                       ├── server:main-<sha>
                                       ├── worker:latest
                                       ├── worker:main-<sha>
                                       ├── frontend:latest
                                       └── frontend:main-<sha>

   打 tag (git tag v1.0.0)
   推送 tag ─────────────────▶ tag v* push
                                │
                                └──▶ release.yml ─────────────▶ ghcr.io
                                       ├── server:1.0.0
                                       ├── worker:1.0.0
                                       ├── frontend:1.0.0
                                       └── 创建 GitHub Release 页面

   每周一 (自动) ───────────▶ dependabot ──────▶ 依赖更新 PR
   每周一 (自动) ───────────▶ security.yml ────▶ 定时安全扫描 + Trivy 镜像扫描
   每晚 (自动) ─────────────▶ nightly-e2e.yml ─▶ 全栈 e2e 回归（鉴权/IDOR 每日守护）
```

> **nightly-e2e.yml（每晚 EDT 03:00 / UTC 07:00 + 手动 `workflow_dispatch`）**：起隔离全栈
> （数据依赖 + server + worker，server 自带 seed）跑 `make test-stack-e2e`——`tests/integration`
> 全量，含 `asset_auth` 的鉴权/IDOR e2e 打真 server :18080。它补上 `ci.yml` 的 `integration-deps`
> 缺的那段「真 server e2e」（PR 门只跑依赖层、无 server），给鉴权/IDOR 安全防线装每日回归守护。
> 末尾 `if:always()` 兜底 down 焚毁隔离栈 + `runner-gc.sh` 有界回收磁盘。

### 核心理念

- **每次代码变更都经过验证**：任何进入 main 的代码都必须通过 CI 检查
- **主干始终可交付**：main 分支的每次 push 都自动构建可部署的 Docker 镜像
- **版本发布一键完成**：只需推送 tag，自动完成镜像构建、版本标记和 Release 创建
- **安全左移**：在 PR 阶段就进行漏洞扫描，而非部署后才发现

### 执行层：本地自托管 Runner（2026-06 切换）

**算力在本机，编排在 GitHub。** 自 2026-06 起，全部 workflow 的 `runs-on` 从计费的
`ubuntu-latest`（GitHub 托管 runner）切到 `[self-hosted, linux, arm64]`（本机自托管 runner）。
动机：账户 Actions 付款失败 / 超 spending limit → 托管 runner 被账户层拦截、job 无法启动。
自托管 runner 在私有仓**免费、且不受 spending limit 限制**，即停止付费、其余照旧。

```
push → GitHub 编排层(云,免费,UI/PR门禁/dependabot 不变) ──派活──▶ 本机 runner(systemd 服务)
                                                                  └─ 宿主原生跑 go/node/docker compose ──红绿回传
```

- 选**宿主机 runner（systemd）**而非容器化 runner：本项目 CI 是 compose 重度型
  （`integration-deps` 起 docker compose 测试栈），宿主跑 compose/bind-mount/localhost 天然对，
  无 DooD 体操，且 CI 环境 = 手动 `make test-stack-e2e` 环境。
- **关机开机自动恢复**：systemd 开机自启 + runner 持久化注册自动重连，零手动步骤。
- 搭建脚本 + 运维文档：[`deployments/ci/setup-runner.sh`](../../deployments/ci/setup-runner.sh) +
  [`deployments/ci/README.md`](../../deployments/ci/README.md)（纳入仓库统一管理）。
- 注意：arm64 自托管产 **arm64 镜像**（原 x86）；ghcr 镜像无内部消费方（部署本地 build），仅及
  假想外部 x86 拉取者。

**配套调整（自托管特性使然）：**

- **关闭 GitHub 缓存服务依赖**：`setup-go`/`setup-node` 的 `cache` 与 docker `cache-from/to: type=gha`
  全部移除——自托管 runner 本机 Go/npm/docker 缓存**跨 run 原生持久化**，再传 GitHub 缓存服务多余；
  且该服务也受账单封顶影响，会让 post 步挂起。改造前正是 `Post Run setup-go`（缓存上传）卡死。
- **每次 CI 跑完有界回收磁盘**：产生 docker 产物的 job 末尾 `if: always()` 调
  [`deployments/ci/runner-gc.sh`](../../deployments/ci/runner-gc.sh)——保留 ~20GB 热 build cache
  供提速，清掉其余 + 悬空镜像 + 停止容器（绝不碰主栈在用资源/数据卷）。
- **Docker Publish 改手动触发**：原「每次 push main」重建推送 3 个无消费方的 ghcr 镜像
  （13 计费分钟/次，是吃满 2000 免费额度的最大单一浪费），改 `workflow_dispatch` 手动；tag 发布
  仍由 `release.yml` 负责。

---

## 2. 设计原则

### 2.1 最小权限

每个 Workflow 只请求其真正需要的权限：

| Workflow | permissions | 说明 |
|----------|------------|------|
| ci.yml | `contents: read` | 只读源码，不写任何东西 |
| docker-publish.yml | `contents: read`, `packages: write` | 需要推送镜像到 ghcr.io |
| release.yml | `contents: write`, `packages: write` | 需要创建 Release 和推送镜像 |
| security.yml | `contents: read`, `security-events: write` | 需要写入安全扫描结果 |

### 2.2 缓存优化

- **Go 依赖**：`actions/setup-go` 内置 `GOPATH/pkg/mod` 缓存，基于 `go.sum` hash
- **npm 依赖**：`actions/setup-node` 的 `cache: npm` 缓存 `~/.npm`，基于 `package-lock.json`
- **Docker 构建**：BuildKit 的 `cache-from/to: type=gha` 利用 GitHub Actions 缓存存储 Docker 构建层

### 2.3 矩阵策略

Docker 镜像构建使用 `strategy.matrix` 并行构建 3 个镜像（server、worker、frontend），而非串行执行，显著缩短构建时间。

### 2.4 版本对齐

- Go 版本通过 `go-version-file: go.mod` 自动从 `go.mod` 读取，而非硬编码，确保 CI 环境与项目声明一致
- Node.js 版本固定为 18（与 Dockerfile 中一致）

---

## 3. CI 持续集成

**文件**：`.github/workflows/ci.yml`

**触发条件**：
- 向 `main` 分支提交 PR 时
- 直接 push 到 `main` 分支时

### 3.1 Job：Go Lint

**目的**：静态代码分析，在编译前发现潜在问题。

**原理**：使用 [`golangci-lint`](https://golangci-lint.run/) 聚合多个 Go linter 进行检查。具体启用的 linter 由 `.golangci.yml` 配置（详见第 8 节）。

**关键步骤**：
```yaml
- uses: golangci/golangci-lint-action@v6
  with:
    version: latest
    args: --timeout=5m
```

`golangci-lint-action` 是官方维护的 GitHub Action，会自动下载并缓存 golangci-lint 二进制文件，比手动 `go install` 更快。`--timeout=5m` 确保大型项目不会因为默认 1 分钟超时而误报。

### 3.2 Job：Go Test

**目的**：运行单元测试，收集覆盖率，设立质量门禁。

**原理**：

1. **竞态检测**：`-race` 标志启用 Go 的竞态检测器，在测试时检测数据竞争。这是并发程序的关键质量保证手段。

2. **覆盖率收集**：`-coverprofile=coverage.out -covermode=atomic` 将每行代码的执行情况写入 `coverage.out`。`atomic` 模式支持并发安全的覆盖率统计。

3. **覆盖率门禁**：
   ```bash
   COVERAGE=$(go tool cover -func=coverage.out | grep total | awk '{print $3}' | tr -d '%')
   ```
   提取总覆盖率百分比，当低于阈值时使用 `::warning::` 语法在 GitHub PR 界面显示警告。初始阈值设为 10%，随着测试完善应逐步提高。

4. **产物上传**：将 `coverage.out` 作为 Artifact 保存，便于后续下载分析或集成到覆盖率服务。

### 3.3 Job：Go Build

**目的**：验证所有二进制文件可以编译成功。

**原理**：`go build -o /dev/null` 只执行编译不保留产物——我们只关心"能不能编译"，不需要实际的二进制文件。分别编译 server、worker、cli 三个目标，确保任何编译错误都能被捕获。

### 3.4 Job：Frontend Check

**目的**：验证前端代码的质量和可构建性。

**原理**：

1. **`npm ci`**（非 `npm install`）：严格按照 `package-lock.json` 安装依赖，不修改 lock 文件，确保可重复构建。
2. **`npm run lint`**：运行 Next.js 内置的 ESLint 检查。
3. **`npm test`**：运行 Vitest 单元测试。
4. **`npm run build`**：执行 Next.js 生产构建，验证 TypeScript 类型检查和页面静态生成。

`working-directory: web/app` 通过 `defaults.run` 设置，避免每个 step 都要 `cd`。

### 3.5 并行执行

四个 Job 之间**没有依赖关系**（没有 `needs` 声明），因此会并行执行。这意味着：
- 总耗时 = max(各 Job 耗时)，而非总和
- 某个 Job 失败不会阻止其他 Job 运行，开发者可以同时看到所有问题

---

## 4. CD 持续交付 — Docker 镜像发布

**文件**：`.github/workflows/docker-publish.yml`

**触发条件**：push 到 `main` 分支

### 4.1 镜像注册表

使用 **GitHub Container Registry (ghcr.io)**，而非 Docker Hub 或其他第三方。原因：

- 与 GitHub 原生集成，使用 `GITHUB_TOKEN` 认证，无需额外 secrets
- 私有仓库的镜像默认也是私有的
- 镜像与仓库在同一平台，便于关联和管理

### 4.2 认证机制

```yaml
- uses: docker/login-action@v3
  with:
    registry: ghcr.io
    username: ${{ github.actor }}
    password: ${{ secrets.GITHUB_TOKEN }}
```

`GITHUB_TOKEN` 是 GitHub Actions 自动注入的临时令牌，具有当前仓库的 `packages: write` 权限。无需手动创建或管理任何密钥。

### 4.3 镜像标记策略

```yaml
tags: |
  type=sha,prefix=main-     # → ghcr.io/.../code-scalpel-server:main-a1b2c3d
  type=raw,value=latest      # → ghcr.io/.../code-scalpel-server:latest
```

- **`main-<sha>`**：每次 push 都生成唯一的、不可变的标签，便于追溯特定提交对应的镜像
- **`latest`**：始终指向最新的 main 构建，方便开发环境部署

`docker/metadata-action` 是 Docker 官方提供的 Action，根据 Git 上下文自动生成符合 OCI 规范的标签和标签。

### 4.4 BuildKit 缓存

```yaml
cache-from: type=gha
cache-to: type=gha,mode=max
```

利用 GitHub Actions 的缓存后端存储 Docker 构建层。`mode=max` 缓存所有中间层（而非只缓存最终层），最大化缓存命中率。这对多阶段构建（multi-stage build）尤为重要——我们的 Dockerfile 都是多阶段构建。

### 4.5 矩阵并行构建

```yaml
strategy:
  matrix:
    include:
      - image: code-scalpel-server
        dockerfile: deployments/docker/Dockerfile.server
        context: .
      - image: code-scalpel-worker
        dockerfile: deployments/docker/Dockerfile.worker
        context: .
      - image: code-scalpel
        dockerfile: web/app/Dockerfile
        context: web/app
```

三个镜像同时构建，互不阻塞。每个 matrix 组合独立运行一个 Job 实例。

---

## 5. Release 版本发布

**文件**：`.github/workflows/release.yml`

**触发条件**：推送以 `v` 开头的 tag（如 `v1.0.0`）

### 5.1 发布流程

```
git tag v1.0.0
git push origin v1.0.0
         │
         ▼
   release.yml 触发
         │
         ├── Job 1: release-images (矩阵构建 3 个镜像)
         │     ├── server:1.0.0, server:1.0
         │     ├── worker:1.0.0, worker:1.0
         │     └── frontend:1.0.0, frontend:1.0
         │
         └── Job 2: create-release (依赖 Job 1 完成)
               ├── 生成 release notes（自上个 tag 以来的 commits）
               └── 创建 GitHub Release 页面
```

### 5.2 语义化版本标签

```yaml
tags: |
  type=semver,pattern={{version}}        # v1.0.0 → 1.0.0
  type=semver,pattern={{major}}.{{minor}} # v1.0.0 → 1.0
```

`docker/metadata-action` 自动解析 semver tag 并生成多级标签。例如推送 `v1.2.3` 会生成：
- `1.2.3`（精确版本）
- `1.2`（次版本，便于自动获取补丁更新）

### 5.3 Release Notes 自动生成

```bash
PREV_TAG=$(git tag --sort=-v:refname | head -2 | tail -1)
NOTES=$(git log --oneline --no-decorate ${PREV_TAG}..HEAD)
```

自动提取自上一个 tag 以来的所有 commit，生成变更日志。Release 页面还会包含 Docker 镜像拉取命令，方便用户直接使用。

### 5.4 Job 依赖

```yaml
create-release:
  needs: release-images
```

`needs` 确保 Release 页面只在镜像构建成功后才创建——避免发布了一个无法部署的版本。

---

## 6. 安全扫描

**文件**：`.github/workflows/security.yml`

**触发条件**：
- 每周一 08:00 UTC（定时）
- PR 到 main（即时）

### 6.1 Go 安全检查

**go vet**：Go 官方的静态分析工具，检查常见的代码错误：
- 不可到达的代码
- 错误的 Printf 格式字符串
- 无效的结构体标签
- 锁的错误复制

**govulncheck**：Go 官方的漏洞扫描工具。与 `npm audit` 不同，govulncheck 不仅检查依赖是否有已知漏洞，还分析你的代码是否**实际调用了**存在漏洞的函数。这意味着它的误报率极低。

### 6.2 前端安全检查

**npm audit**：扫描 `node_modules` 中所有包的已知漏洞。`--omit=dev` 只检查生产依赖（开发依赖的漏洞通常不会影响生产环境）。

使用 `|| true` 是因为 npm audit 在发现任何级别的漏洞时都会返回非零退出码。我们希望看到报告但不一定让 CI 因为低风险漏洞而失败——应人工评估后决定是否修复。

### 6.3 Docker 镜像扫描

**Trivy**：Aqua Security 开源的容器安全扫描器。只在定时任务中运行（`if: github.event_name == 'schedule'`），因为完整的镜像构建 + 扫描耗时较长，不适合放在 PR 检查中。

```yaml
- uses: aquasecurity/trivy-action@master
  with:
    image-ref: scan-target:latest
    severity: CRITICAL,HIGH
```

只报告 CRITICAL 和 HIGH 级别的漏洞，避免被大量低风险问题淹没。

### 6.4 为什么安全扫描要在 PR 阶段就运行

传统做法是只在部署后扫描，但这意味着：
1. 漏洞已经进入主干
2. 修复需要额外的 PR
3. 时间窗口内生产环境可能已经暴露

在 PR 阶段扫描意味着**有漏洞的代码根本不会合并到 main**。

---

## 7. 依赖自动更新 — Dependabot

**文件**：`.github/dependabot.yml`

### 7.1 原理

Dependabot 是 GitHub 原生的自动依赖更新服务。它会：
1. 定期检查项目的依赖声明文件（go.mod、package.json、Dockerfile、workflow 文件）
2. 与上游仓库对比，发现有新版本时自动创建 PR
3. PR 中包含版本变更、更新日志和兼容性信息

### 7.2 覆盖的四个生态系统

| 生态系统 | 目录 | 频率 | 说明 |
|---------|------|------|------|
| **gomod** | `/` | 每周一 | Go 第三方库更新（gin、gorm、neo4j 等）|
| **npm** | `/web/app` | 每周一 | 前端库更新（Next.js、React、Tailwind 等）|
| **docker** | `/deployments/docker` | 每月 | 基础镜像更新（golang、node、distroless 等）|
| **github-actions** | `/` | 每月 | CI 工具更新（checkout、setup-go 等）|

### 7.3 配置细节

- **`open-pull-requests-limit: 5`**：每个生态系统最多同时开 5 个 PR，避免一次性涌入太多更新
- **`labels`**：自动为 PR 打标签（`dependencies` + 生态系统名），便于在 PR 列表中筛选
- **`commit-message.prefix: "chore(deps):"`**：遵循项目的 Conventional Commits 规范

### 7.4 实际效果

配置推送后，Dependabot 立即开始工作。在首次运行中就自动创建了 10+ 个依赖更新 PR，包括：
- Go：gin 1.11.0→1.12.0、pgx 5.6.0→5.8.0、minio-go 7.0.98→7.0.99
- npm：jsdom、autoprefixer、react-dom 等
- GitHub Actions：setup-go v5→v6

---

## 8. 代码质量 — golangci-lint

**文件**：`.golangci.yml`

### 8.1 启用的 Linter

| Linter | 类别 | 检查内容 |
|--------|------|---------|
| **govet** | 正确性 | 编译器级别的静态分析（Printf 格式、锁复制等）|
| **errcheck** | 正确性 | 检查是否忽略了 error 返回值 |
| **staticcheck** | 正确性 | 高级静态分析（废弃 API、无效代码路径等）|
| **unused** | 整洁 | 检测未使用的变量、常量、类型 |
| **gosimple** | 风格 | 建议更简洁的写法 |
| **ineffassign** | 正确性 | 检测无效的赋值（赋值后从未使用）|
| **typecheck** | 正确性 | 类型检查（通常由编译器完成，但在 CI 中可以更早发现）|
| **gocritic** | 质量 | 诊断和性能相关的代码模式检查 |
| **gofmt** | 风格 | 检查代码是否经过 gofmt 格式化 |
| **misspell** | 质量 | 检查注释和字符串中的拼写错误 |
| **exportloopref** | 正确性 | 检测循环变量的指针逃逸（Go 1.22 前的经典 bug）|

### 8.2 为什么禁用了某些检查

- **`fieldalignment`**：要求结构体字段按大小排列以减少内存填充。对现有代码改动太大，且收益有限
- **`shadow`**：禁止变量遮蔽。Go 社区对此争议较大，且在既有代码中过于吵闹
- **测试文件的 errcheck**：测试代码中经常故意忽略 error（如 `defer resp.Body.Close()`），不应强制要求

### 8.3 排除目录

```yaml
exclude-dirs:
  - .tmp          # 临时文件
  - vendor        # 第三方代码
  - example       # 示例数据
  - docs/archive/m1-refactoring/verification-docs  # M1 重构验证记录（历史）
```

这些目录不是核心业务代码，无需进行 lint 检查。

---

## 9. 测试体系

CI 流水线依赖的测试体系（在前一个任务中搭建）：

```
测试层级         目录                     运行命令               依赖       CI 中运行
────────────────────────────────────────────────────────────────────────────────────
单元测试 (13+)  pkg/*_test.go           make test-unit          无          ✅ ci.yml
集成测试 (9)    tests/integration/      make test-integration   运行中 API  ❌ 需部署
E2E 测试 (12)   tests/e2e/              make test-e2e           完整部署    ❌ 需部署
前端测试 (44+)  web/app/src/__tests__/  make test-frontend      Node.js    ✅ ci.yml
覆盖率报告      -                       make test-coverage      无          ✅ ci.yml
```

CI 中只运行**不需要外部依赖**的测试（单元测试和前端测试）。集成测试和 E2E 测试需要数据库和完整部署，适合在 staging 环境中运行。

---

## 10. 文件清单与职责

```
.
├── .github/
│   ├── workflows/
│   │   ├── ci.yml               ← PR/push CI 检查（lint + test + build）
│   │   ├── docker-publish.yml   ← main 合并后自动构建 Docker 镜像
│   │   ├── release.yml          ← tag v* 触发版本发布
│   │   └── security.yml         ← 安全漏洞扫描（定时 + PR）
│   └── dependabot.yml           ← 自动依赖更新配置
├── deployments/
│   └── ci/
│       ├── setup-runner.sh      ← 本地自托管 runner 搭建脚本（幂等，token 不外露）
│       └── README.md            ← 自托管 runner 架构/搭建/重启恢复/排错/卸载
├── .golangci.yml                ← Go 静态分析 linter 配置
├── Makefile                     ← 本地开发命令（包含 test-* targets）
└── tests/
    ├── e2e/                     ← 端到端测试
    ├── integration/             ← API 集成测试
    └── testutil/                ← 共享测试工具
```

---

## 11. 日常操作手册

### 11.1 日常开发流程

```bash
# 1. 创建功能分支
git checkout -b feat/my-feature

# 2. 本地开发和测试
make test-unit           # 跑单元测试
make test-frontend       # 跑前端测试

# 3. 提交并推送
git push origin feat/my-feature

# 4. 创建 PR → CI 自动运行
#    等待 Go Lint / Go Test / Go Build / Frontend Check 全部 ✅

# 5. Code Review → 合并
#    合并后 docker-publish.yml 自动构建 Docker 镜像
```

### 11.2 发布新版本

```bash
# 1. 确保 main 分支稳定
# 2. 打版本 tag
git tag v1.0.0
git push origin v1.0.0

# 3. release.yml 自动运行：
#    - 构建 3 个带版本号的 Docker 镜像
#    - 创建 GitHub Release 页面

# 4. 在服务器上使用新版本镜像
docker pull ghcr.io/quboliu/code-scalpel-server:1.0.0
docker pull ghcr.io/quboliu/code-scalpel-worker:1.0.0
docker pull ghcr.io/quboliu/code-scalpel:1.0.0
```

### 11.3 处理 Dependabot PR

```bash
# 1. 检查 Dependabot PR 列表
gh pr list --label dependencies

# 2. 查看某个 PR 的 CI 状态
gh pr checks <pr-number>

# 3. 如果 CI 通过，合并
gh pr merge <pr-number> --squash

# 4. 批量合并低风险更新（如 patch 版本）
gh pr list --label dependencies --json number,title \
  | jq -r '.[] | select(.title | test("bump.*from.*to")) | .number' \
  | xargs -I{} gh pr merge {} --squash
```

### 11.4 查看安全扫描结果

```bash
# 查看最近的安全扫描运行
gh run list --workflow security.yml --limit 5

# 查看某次扫描的详细日志
gh run view <run-id> --log
```

### 11.5 本地运行 lint

```bash
# 安装 golangci-lint
go install github.com/golangci/golangci-lint/cmd/golangci-lint@latest

# 运行（使用 .golangci.yml 配置）
golangci-lint run ./...

# 或使用 Makefile
make lint
```

---

## 12. 搭建过程记录

### 12.1 前置状态

搭建 CI/CD 之前，项目状态如下：
- 仓库：GitHub 私有仓库 `quboliu/code-scalpel`
- Workflow 数量：0
- `.github/` 目录：不存在
- `.golangci.yml`：不存在
- 分支保护：无

### 12.2 搭建步骤

1. **创建目录结构**：`mkdir -p .github/workflows`

2. **编写 CI Workflow**（ci.yml）：
   - 设计四个并行 Job 分别覆盖 lint、test、build、frontend
   - 选择 `go-version-file: go.mod` 而非硬编码版本号
   - 添加覆盖率门禁逻辑

3. **编写 Docker 发布 Workflow**（docker-publish.yml）：
   - 选择 ghcr.io 作为镜像仓库（与 GitHub 原生集成）
   - 使用 matrix 策略并行构建 3 个镜像
   - 配置 BuildKit 缓存加速构建

4. **编写 Release Workflow**（release.yml）：
   - 基于 semver tag 触发
   - 添加自动 release notes 生成
   - 确保镜像构建成功后才创建 Release（`needs` 依赖）

5. **编写安全扫描 Workflow**（security.yml）：
   - 选择 govulncheck（而非 nancy/snyk）因为它分析实际调用路径
   - 选择 Trivy（而非 Grype/Clair）因为它是最广泛使用的开源扫描器
   - Docker 扫描仅在定时任务中运行以节省 CI 时间

6. **编写 Dependabot 配置**（dependabot.yml）：
   - 覆盖 4 个生态系统：gomod、npm、docker、github-actions
   - 设置合理的更新频率和 PR 上限

7. **编写 golangci-lint 配置**（.golangci.yml）：
   - 选择稳定、成熟的 linter
   - 为现有代码库设置合理的排除规则
   - 排除非业务代码目录

8. **验证**：
   - YAML 语法检查通过
   - `go vet` 无问题
   - 推送后 Workflows 自动注册
   - Dependabot 立即创建了 10+ 个依赖更新 PR

### 12.3 遇到的问题

- **GitHub Actions Billing 限制**：推送后 Docker Publish 和 CI 均报 `The job was not started because recent account payments have failed or your spending limit needs to be increased`。这是账户层面的限制，需要在 GitHub Settings → Billing & plans 中解决，不是配置问题。

---

## 13. 后续演进建议

### 短期（1-2 周）

| 项目 | 说明 |
|------|------|
| 解决 GitHub Actions Billing | 确保 Actions 有足够额度运行 CI |
| 配置分支保护 | 要求 PR 通过 CI 才能合并 main |
| 修复 golangci-lint 报告 | 首次运行后根据报告修复 lint 问题 |
| 提升覆盖率阈值 | 随着测试增加，从 10% 逐步提到 30%、50% |

### 中期（1-3 月）

| 项目 | 说明 |
|------|------|
| Staging 环境自动部署 | main 合并后自动部署到 staging 并运行集成测试 |
| CODEOWNERS 文件 | 按目录指定 reviewer，自动分配 PR 审查者 |
| PR 模板 | 创建 `.github/pull_request_template.md` 规范 PR 描述 |
| 覆盖率可视化 | 集成 Codecov 或 Coveralls，在 PR 中显示覆盖率变化 |

### 长期（3+ 月）

| 项目 | 说明 |
|------|------|
| 生产部署自动化 | 基于 Release 自动部署到生产环境 |
| 蓝绿/金丝雀部署 | 灰度发布策略 |
| 监控告警集成 | 部署后自动检查 Prometheus 告警 |
| 性能基准测试 | 在 CI 中运行 benchmark，检测性能退化 |

### 配置分支保护（推荐立即执行）

```bash
# 通过 gh CLI 配置分支保护规则
gh api repos/quboliu/code-scalpel/branches/main/protection \
  -X PUT \
  -H "Accept: application/vnd.github+json" \
  --input - <<'EOF'
{
  "required_status_checks": {
    "strict": true,
    "contexts": ["Go Lint", "Go Test", "Go Build", "Frontend Check"]
  },
  "enforce_admins": false,
  "required_pull_request_reviews": {
    "required_approving_review_count": 1
  },
  "restrictions": null
}
EOF
```

此命令会要求所有合并到 main 的 PR 必须：
1. 通过全部 4 个 CI Job
2. 至少获得 1 人 approve
