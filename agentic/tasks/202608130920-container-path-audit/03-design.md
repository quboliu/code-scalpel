# 整改设计、风险与回滚

task-id：`202608130920-container-path-audit`

## 最终边界

```text
Aranya/code-scalpel/
├── Dockerfile / Compose / scripts / versioned config
└── read-only source/config bind allowlist

BUILD/projs/code-scalpel/
├── runtime/...              # 所有持久化容器数据
├── fixtures/seed-assets/    # 只读测试仓库语料
├── cache/...                # 构建缓存
├── secrets/.api_key         # 本机容器 secret，不入 Git
├── backups/
└── tmp/
```

## 路径门禁设计

- `CS_API_KEY_FILE` 与数据、cache、backup、tmp 变量一样通过 `cs_require_build_path`，默认
  `$CS_PROJECT_BUILD_ROOT/secrets/.api_key`。
- BUILD 下 bind 可读写或只读；Aranya bind 必须同时满足 `read_only: true` 和精确 source/target
  allowlist。allowlist 只包括：整个 monorepo/后端源码到 `/workspace`、Prometheus 配置、perf
  Prometheus 配置、Grafana provisioning/dashboard 与 Caddyfile。
- Compose 解析结果若出现 `type: volume` 立即失败；tmpfs 允许，因为它不落宿主机持久路径。
- bind 必须继续声明 `create_host_path: false`，避免 Docker 静默在错误位置创建目录。
- 官方可创建/重建容器的入口统一经过 wrapper；Docker Compose 文件注释也只展示 wrapper 命令。

## 实施切片

1. 改 secret 默认值、变量分类和示例配置。
2. 收紧 wrapper 的 Aranya bind allowlist 与 named-volume 门禁。
3. 把 backend Makefile、perf 控制/采集脚本及部署示例切换到 wrapper。
4. 修复统一静态检查，新增直接 Compose 入口、旧 `.data`、Aranya secret 与 named volume 检查。
5. 补负向 fixture，运行 Shell、路径、Compose 矩阵和 Docker 现状验证。
6. 只在确认没有任何容器引用后，按精确 image ID 删除过时的 `code-scalpel-*` 镜像；禁止全局 prune。

## 风险评估

- 验证栈如果依赖旧 `backend/.api_key`，整改后会在 BUILD secret 缺失时 fail-closed；这是有意的
  安全行为。当前旧文件本来就不存在，因此不丢失可用凭证。
- allowlist 过窄可能拒绝未来新增的合法只读 config bind。新增 bind 时必须同时更新 allowlist 和
  测试，避免静默扩大 Aranya 暴露面。
- wrapper 参数转发若改错，可能影响 Makefile/perf 命令；通过 `config`、Shell 语法与既有测试
  验证，不实际启动容器。
- 不触碰数据目录，因此不存在数据库内容迁移或格式变更风险。
- 删除的本机镜像会增加下次部署的重建时间，但不影响源码或持久数据；镜像均可从 Aranya 源码重建。

## 回滚方案

本轮没有持久数据变更。若入口或 allowlist 引发非预期兼容问题，可只回滚本任务的配置/脚本
diff；删除的镜像可通过受控 wrapper 从 Aranya 源码重新构建。不得以把 secret 或数据放回 Aranya
作为长期回滚。

## 灰度与监控

- 先用 `config` 覆盖全部 15 组拓扑，再运行负向测试；不直接起栈。
- 下次真实部署前先执行统一静态检查；部署后使用 `check-deployment-paths.sh --live` 验证容器
  实际 mount，并确认 Docker volume mount 为零。
- 工作台 doctor 继续监控 Aranya→BUILD 软链接和可写 Aranya bind。
