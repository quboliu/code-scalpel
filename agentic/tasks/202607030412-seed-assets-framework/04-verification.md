# 验证记录

## 目录验证

- 已创建外部目录：
  - `/home/quboliu/WorkSpace/Aranya/Data/code-scalpel-seed-assets/articles/`
  - `/home/quboliu/WorkSpace/Aranya/Data/code-scalpel-seed-assets/diagrams/`
  - `/home/quboliu/WorkSpace/Aranya/Data/code-scalpel-seed-assets/skills/`
- 外部根目录现在包含四类子目录：`articles`、`codesets`、`diagrams`、`skills`。
- 仓库内 `seed-assets/articles`、`seed-assets/diagrams`、`seed-assets/skills` 均只保留 `.gitignore/.gitkeep`。

## 测试

```text
go test ./internal/bootstrap -run SeedAssets -count=1
ok  	github.com/quboliu/code-scalpel/backend/internal/bootstrap	0.015s

go test ./internal/bootstrap -count=1
ok  	github.com/quboliu/code-scalpel/backend/internal/bootstrap	0.021s
```

## Compose 验证

以下命令通过：

```text
docker compose -f deployments/docker-compose.yml config --quiet
docker compose -f deployments/docker-compose.perf.yml config --quiet
docker compose -f deployments/docker-compose.doctmpl-verify.yml config --quiet
docker compose -f deployments/docker-compose.csui.yml config --quiet
docker compose -f deployments/docker-compose.test-deps.yml -f deployments/docker-compose.test-stack.yml config --quiet
```

主栈解析后包含：

```text
/app/seed-assets
/app/seed-assets/codesets
/app/seed-assets/articles
/app/seed-assets/diagrams
/app/seed-assets/skills
```

## 未执行项

未重启 live server。本任务只铺设 articles、diagrams、skills 的存储/挂载框架，不改变运行时导入行为。
