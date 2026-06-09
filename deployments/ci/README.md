# 本地自托管 CI Runner（方案 B：宿主机 systemd）

把 GitHub Actions 的**算力**从计费托管 runner 切到本机 arm64，**停止付费、其余照旧**：
编排层、`ci.yml` 逻辑、PR 门禁、Actions UI、dependabot 全不变，只是改在自己机器上跑。

> 自托管 runner 在私有仓**免费**，且**不受账户 spending limit 限制**——即使账单红着也照跑绿。
> 这正是绕开当前「付款失败→托管 runner 被拦」全红的办法。

## 架构

```
push → GitHub 编排层(云,免费) ──派活──▶ 本机 self-hosted runner (systemd 服务)
                                          └─ 跑 go/node/docker compose(宿主原生)──红绿回传 GitHub UI
```

选方案 B（宿主机 runner）而非容器化 runner（A）的原因：本项目 CI 是 **compose 重度型**
（`integration-deps` job 用 `scripts/test-stack.sh` 起 docker compose 测试栈）。runner 跑在宿主时
compose / bind-mount / 宿主端口 / localhost **天然对**，且 CI 环境 = 手动 `make test-stack-e2e`
环境，保真度最高、无 DooD 体操。

## 搭建（一次）

```bash
# 1) 配置 runner（无需 sudo，token 自动 mint 且不外露）
deployments/ci/setup-runner.sh

# 2) 安装并启动 systemd 服务（需 sudo，按脚本末尾提示亲跑）
cd ~/actions-runner
sudo ./svc.sh install "$USER"
sudo ./svc.sh start
```

默认安装到 `~/actions-runner`（**仓库外**，避免污染 + 凭证泄漏）。可用环境变量覆盖：
`REPO` / `RUNNER_DIR` / `RUNNER_NAME` / `LABELS` / `RUNNER_VERSION`。

## 关机开机恢复（核心诉求）

无需任何手动步骤：

```
开机 → systemd 启 docker(已 enabled) → systemd 启 runner 服务(svc.sh 已 enable)
     → runner 复用持久化注册(~/actions-runner/.runner/.credentials)自动重连 GitHub → CI 就绪
```

- runner 服务由 systemd 托管，开机自启 + 崩溃自重启（与主栈 `unless-stopped` 等价）。
- 注册凭证持久化在 `RUNNER_DIR`，重启复用，**不需重新 token**。
- 唯一边角：若**正好在 job 跑到一半时关机**，那次 job 中断失败；机器再开 runner 自动回来，下次照常。

## 验证

```bash
sudo ~/actions-runner/svc.sh status                       # active (running)
gh api repos/quboliu/code-scalpel/actions/runners --jq '.runners[]|{name,status}'  # online
gh run list --limit 5                                     # 切换后 conclusion 转 success
```

## 磁盘纪律（本机已知痛点）

CI 在本机 build server/worker/frontend 镜像会吃盘。**复用已配的 builder GC**（daemon.json 20GB
上限自动回收），并定期巡检：

```bash
docker system df              # 看 build cache 增长
docker builder prune -f       # 必要时手动回收（不要 docker system prune --volumes，会误删数据）
```

`_work`（runner 工作区/checkout）在 `RUNNER_DIR` 下，与仓库隔离。

## 常用运维

```bash
sudo ~/actions-runner/svc.sh status|stop|start          # 服务起停
journalctl -u 'actions.runner.*' -f                     # runner 日志
```

## 卸载/回滚

```bash
cd ~/actions-runner
sudo ./svc.sh stop && sudo ./svc.sh uninstall           # 移除 systemd 服务
./config.sh remove --token "$(gh api -X POST repos/quboliu/code-scalpel/actions/runners/remove-token --jq .token)"
rm -rf ~/actions-runner                                  # 删安装目录
# 把 workflow 的 runs-on 改回 ubuntu-latest（账单恢复后用回托管）即可。
```

## workflow 侧改动

4 个 workflow 的 `runs-on: ubuntu-latest` → `runs-on: [self-hosted, linux, arm64]`，
匹配本 runner 的标签（`self-hosted` + `linux` + `arm64`）。其余逻辑不变。

完整 CI/CD 设计见 [`docs/guides/cicd.md`](../../docs/guides/cicd.md)。
