# commands.md

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `rg -n "Admin123456|NEO4J_PASSWORD|MINIO_SECRET_KEY|MINIO_ROOT_PASSWORD|CORS_ALLOWED_ORIGINS|cors_allow_origin|ENVIRONMENT|DEMO_USER_ENABLED|JWT_SECRET|HOCUSPOCUS_JWT_SECRET|INTERNAL_TOKEN" deployments/docker-compose.yml` | 盘点主 compose 中 dev/prod 需要覆盖的 env 与弱值 | 成功，定位到 server、neo4j、minio、minio-init、worker/generation-worker、grafana 等相关键 |
| 2 | `docker compose -f <inline base> -f <inline override> config` | 验证 base environment list + override environment map 的合并行为 | 成功，输出保留 base `B`，覆盖 `A`，新增 `C` |
| 3 | `apply_patch` | 新增 `deployments/docker-compose.prod.yml`、`deployments/.env.prod.example`、`deployments/PRODUCTION.md` | 成功 |
| 4 | `docker compose -f deployments/docker-compose.yml -f deployments/docker-compose.prod.yml --env-file <临时 env> config` | 正向验证 prod override 渲染；临时 env 中 secret 由 `openssl rand -base64 48` 生成 | 成功，确认 production/demo/secret/CORS/弱值清除、env 合并保留、MinIO prod init 无 wildcard CORS/restart |
| 5 | `docker compose -f deployments/docker-compose.yml -f deployments/docker-compose.prod.yml config`（配合 `env -u` 清掉必需变量） | 负向验证 `${VAR:?}` 缺失即失败 | 成功，按预期报 `NEO4J_PASSWORD` 缺失 |
| 6 | `rg -n "Admin123456|localhost:3000|cors_allow_origin=\"\\*\"" deployments/docker-compose.prod.yml deployments/.env.prod.example deployments/PRODUCTION.md` | 静态检查新增部署产物中弱值与开发 CORS 兜底 | 成功，新配置/example 无弱值；文档仅在上线检查中提到禁止 wildcard CORS |
| 7 | `awk -F= '/^[A-Z_]+=/{ if ($2 != "") { print FILENAME ":" NR ":" $0; bad=1 } } END { exit bad }' deployments/.env.prod.example` | 验证 `.env.prod.example` 变量值全部为空 | 成功，无输出 |
| 8 | `git check-ignore -v deployments/.env.prod.example` / `git status --short` | 确认 `.env.prod.example` 可作为任务产物显示 | 成功，新增 `.gitignore` 精确例外后 `git status` 显示该文件 |
| 9 | `rg -n "Admin123456!|localhost:3000" deployments/docker-compose.prod.yml deployments/.env.prod.example` | 最终检查 prod override/example 不含弱口令与开发 CORS 兜底 | 预期无匹配，`rg` 返回 1 |
| 10 | `rg -n "cors_allow_origin=\"\\*\"" deployments/docker-compose.prod.yml deployments/.env.prod.example` | 最终检查 prod override/example 不含 MinIO wildcard CORS 命令 | 预期无匹配，`rg` 返回 1 |
| 11 | `ls -la /tmp \| rg 'code-scalpel-prod-(env\|config\|missing)'` | 确认临时 env/config/error 文件已清理 | 预期无匹配，`rg` 返回 1 |
