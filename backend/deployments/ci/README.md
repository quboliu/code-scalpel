# CI 总索引（Code Scalpel）

> 本目录（`deployments/ci/`）是**整套 CI/CD 的单一入口**。CI 的文件按工具约定散在 7 处
> （GitHub 强制 `.github/`、golangci 默认根目录等，无法物理合并），本页是导航总图：
> 每一块在哪、干啥、怎么改、怎么重建，从这里一处掌控全局。

## 一、CI 全景地图（每一块在哪）

| 位置 | 内容 | 职责 | 能否挪 |
| --- | --- | --- | --- |
| `.github/workflows/ci.yml` | 主 CI（6 job：Go Lint/Test/Build、Frontend Check、Integration、Agent Eval）| 每次 push/PR 的质量门 | ❌ GitHub 强制路径 |
| `.github/workflows/nightly-e2e.yml` | 全栈 e2e（起 server+worker 隔离全栈跑 `make test-stack-e2e`，含 asset_auth 鉴权/IDOR e2e）| 每晚定时 + 手动；补 ci.yml integration-deps 缺的「真 server e2e」 | ❌ GitHub 强制路径 |
| `.github/workflows/docker-publish.yml` | 构建推送 3 个 ghcr 镜像 | **仅手动触发**（workflow_dispatch）| ❌ |
| `.github/workflows/release.yml` | `v*` tag 发布镜像 + GitHub Release | tag 触发 | ❌ |
| `.github/workflows/security.yml` | govulncheck / npm audit / trivy | schedule + PR | ❌ |
| `.github/dependabot.yml` | 依赖更新策略（**security-only**）| 仅安全更新，例行版本更新已关 | ❌ GitHub 强制 |
| `.github/coverage-floor` | 覆盖率棘轮阈值（只升不降）| Go Test job 用 | ❌ 与 workflow 绑 |
| `deployments/ci/setup-runner.sh` | 自托管 runner 搭建脚本 | 下载/校验/注册 runner | ✅（本目录）|
| `deployments/ci/runner-gc.sh` | CI 跑完有界回收磁盘 | docker 产物 job 末尾 `if:always()` 调用 | ✅（本目录）|
| `deployments/ci/README.md` | **本文件——CI 总索引** | 导航 + 重建 checklist | ✅ |
| `.golangci.yml` | golangci-lint v2 配置 | Go Lint job 用 | ⚠️ golangci 默认根目录 |
| `scripts/test-stack.sh` | 隔离测试栈起停 | Integration job + 本地共用 | ⚠️ 非纯 CI |
| `deployments/docker-compose.test-deps.yml` / `test-stack.yml` | 隔离依赖栈 / 全栈 overlay | Integration + 本地 e2e | ⚠️ 非纯 CI |
| `Makefile` | `test-stack-e2e` 等 CI 目标 | 本地复现 CI | ⚠️ |
| `docs/guides/cicd.md` | CI/CD 完整设计文档 | 深入说明 | ✅ |

## 二、核心事实（现状）

- **算力在本机自托管 runner**（停止付费）：GitHub 编排，本机 arm64 跑。私有仓自托管**免费、不占
  2000 托管分钟额度、不受 spending-limit 限制**——账单红着也跑绿。`runs-on: [self-hosted, linux, arm64]`。
- **方案 B（宿主机 systemd runner，非容器化）**：本项目 CI 是 compose 重度型（Integration 起 docker
  compose 测试栈），宿主跑 compose/bind-mount/localhost 天然对、无 DooD，CI 环境 = 手动 `make test-stack-e2e`。
- 工具链版本：**golangci-lint v2.12.2**（v1 末代 go1.24 构建拒 go1.25+ 项目）；CI **Node 20**（Node 18
  缺 node:util styleText）。

## 三、🔴 自托管铁律：必须关掉所有 GitHub 缓存服务

GitHub 缓存服务也受账单 spending-limit 影响，自托管上会让步骤**挂起/abort**；且本机缓存本就跨 run
持久化，传 GitHub 缓存纯多余。**加任何用 `actions/cache` 的 step 都要关缓存**。已关的：

- `setup-go` → `cache: false`
- `setup-node` → 去掉 `cache: npm`
- `docker/build-push-action` → 删 `cache-from/to: type=gha`
- `golangci-lint-action` → `skip-cache: true`

## 四、搭建 / 换机重建 checklist（零遗漏）

换台机器或重建 CI，依次执行：

```bash
# 1) 前置：Docker 装好并开机自启（systemctl enable docker），用户在 docker 组、有 sudo、gh 已登录。

# 2) 自托管 runner（配置无需 sudo；token 自动 mint 不外露）
deployments/ci/setup-runner.sh
cd ~/actions-runner && sudo ./svc.sh install "$USER" && sudo ./svc.sh start   # 需 sudo

# 3) golangci-lint v2.12.2（CI 由 action 自动装；本地开发用）
#    go install 若缺 ld，可下载预编译：
curl -fsSL https://github.com/golangci/golangci-lint/releases/download/v2.12.2/golangci-lint-2.12.2-linux-arm64.tar.gz \
  | tar xz -C /tmp --strip 1 && cp /tmp/golangci-lint ~/go/bin/

# 4) ⚠️ GitHub 仓库 Settings（唯一无法进仓库的部分，必须手动/API 开）：
gh api -X PUT repos/quboliu/code-scalpel/vulnerability-alerts          # Dependabot 漏洞告警
gh api -X PUT repos/quboliu/code-scalpel/automated-security-fixes      # 自动安全修复 PR

# 5) 验证
sudo ~/actions-runner/svc.sh status                                          # active (running)
gh api repos/quboliu/code-scalpel/actions/runners --jq '.runners[]|{name,status}'  # online
```

> **第 4 步是唯一进不了 git 仓库的东西**：GitHub 仓库 Settings 开关存在 GitHub 服务端，不是仓库文件。
> 这两个安全开关务必重建时手动开（dependabot security-only 依赖它们才有意义）。

## 五、关机开机恢复（已验证）

无需手动：开机 → systemd 启 docker → 启 runner 服务 → runner 复用持久化注册自动重连 → CI 就绪
（实测开机 6s 后 online）。唯一边角：正好跑 job 到一半关机，那次 job 失败，再开机自动恢复。

## 六、运维 / 磁盘 / 卸载

```bash
# 运维
sudo ~/actions-runner/svc.sh status|stop|start
journalctl -u 'actions.runner.*' -f

# 磁盘（CI build 镜像吃盘；runner-gc.sh 每次跑完有界回收 + daemon.json builder GC 20GB 上限）
docker system df
docker builder prune --keep-storage=20GB -f     # 不要 docker system prune --volumes（误删数据）

# 卸载/回滚
cd ~/actions-runner
sudo ./svc.sh stop && sudo ./svc.sh uninstall
./config.sh remove --token "$(gh api -X POST repos/quboliu/code-scalpel/actions/runners/remove-token --jq .token)"
rm -rf ~/actions-runner
# workflow 的 runs-on 改回 ubuntu-latest 即用回 GitHub 托管（账单恢复后）。
```

完整 CI/CD 设计与各 job 细节见 [`docs/guides/cicd.md`](../../docs/guides/cicd.md)。
