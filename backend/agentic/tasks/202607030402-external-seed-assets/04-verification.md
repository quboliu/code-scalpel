# 验证记录

## 数据迁移验证

- 已创建外部目录：`/home/quboliu/WorkSpace/Aranya/Data/code-scalpel-seed-assets/codesets/`
- 已将仓库内 `seed-assets/codesets/` 的 41 个直接项目目录移动到外部目录。
- 仓库内 `seed-assets/codesets/` 仅保留 `.gitignore` 和 `.gitkeep` 占位。
- `seed-assets/codesets.manifest` 与外部目录直接子目录对账无差异。
- 外部 codesets 目录当前总大小约 `15G`。

## 单测

```text
go test ./internal/bootstrap -run SeedAssets -count=1
ok  	github.com/quboliu/code-scalpel/backend/internal/bootstrap	0.013s

go test ./internal/bootstrap -count=1
ok  	github.com/quboliu/code-scalpel/backend/internal/bootstrap	0.020s
```

## Compose 解析

通过：

```text
docker compose -f deployments/docker-compose.yml config --quiet
docker compose -f deployments/docker-compose.perf.yml config --quiet
docker compose -f deployments/docker-compose.doctmpl-verify.yml config --quiet
docker compose -f deployments/docker-compose.csui.yml config --quiet
docker compose -f deployments/docker-compose.test-deps.yml -f deployments/docker-compose.test-stack.yml config --quiet
```

补充说明：`deployments/docker-compose.test-stack.yml` 单文件解析会失败，原因是它按既有设计依赖 `docker-compose.test-deps.yml` 提供 `postgres/neo4j/minio/redis`。使用项目脚本同等的组合方式解析通过。

## 未执行项

未重启 live server。原因：重启会触发 41 个外部 codeset 的启动期 seed 检查/打包/上传路径，属于较重的运行时副作用；本次先完成代码、配置、数据迁移和静态/单测验证。
