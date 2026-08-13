# 迁移前现状

task-id：`202608130423-build-boundary-migration`

## 运行态

- Compose project `code-scalpel` 有 21 个容器，`frontend` 有 2 个，`dev` 有 1 个；合计
  24 个 `codescalpel-*` 容器。
- 它们的 label 仍记录历史检出路径，但 bind mount 实际数据位于当前
  `projs/00-代码手术刀/data/code-scalpel/`。
- CodeJym/CodeJym Demo 容器属于其他项目，不在本轮停止或清理范围。
- Code Scalpel 没有 Docker named volume；正式状态均为 bind mount，因此迁移时不删 volume。

## Aranya 内大体积状态

- `../data/code-scalpel/`：约 16 GiB，包含 PostgreSQL、Neo4j、MinIO、Redis、Grafana、
  Prometheus 与 server memories。
- `../data/code-scalpel-seed-assets/`：约 15 GiB，本机 bootstrap/测试 fixtures。
- `frontend/.next/`：约 1.7 GiB；`frontend/node_modules/`：约 1.5 GiB。
- `backend/deployments/docker/worker-ts/node_modules/`、`backend/ops/backups/`、
  `frontend/public/mindcache-doc-assets/`、`frontend/test-results/`、
  `frontend/tsconfig.tsbuildinfo` 与 Joern cache 均为可变或可再生产物。

## 配置问题

- 主栈和多个持久化验证栈默认回落到 `CS_WORKSPACE_ROOT/data/code-scalpel*`。
- `scripts/deployment-paths.sh` 和 `scripts/compose.sh` 的旧硬门只允许工作区内部路径，阻止合法的
  BUILD 外置目录。
- 运维备份、Joern cache 与 `.scratchpad` 也默认写入仓库或工作区。
