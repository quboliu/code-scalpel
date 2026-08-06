# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git status --short --branch && git log -1 --oneline` | 确认当前分支和工作区状态 | 当前为 `feat/studio-nodes`，起始状态干净 |
| 2 | `rg -n "seed-assets\|CS_SEED_ASSETS\|seed assets\|seedAssets" ... --glob '!seed-assets/codesets/**'` | 定位 seed 代码和 compose 挂载 | 找到 `internal/bootstrap/seed_assets.go` 与 5 个 compose 文件 |
| 3 | `go test ./internal/bootstrap -run SeedAssets -count=1` | 变更前 seed 相关测试基线 | 通过 |
| 4 | `find seed-assets/codesets -mindepth 1 -maxdepth 1 -type d -printf '%f\n' \| sort` | 生成待纳入 manifest 的 codeset 目录清单 | 找到 41 个项目目录 |
| 5 | `realpath -m deployments/../../../../Data/code-scalpel-seed-assets/codesets` | 验证 compose 相对默认路径解析 | 解析到 `/home/quboliu/WorkSpace/Aranya/Data/code-scalpel-seed-assets/codesets` |
| 6 | `mkdir -p /home/quboliu/WorkSpace/Aranya/Data/code-scalpel-seed-assets/codesets && find seed-assets/codesets -mindepth 1 -maxdepth 1 -type d -exec mv -t ... {} +` | 创建外部目录并移动 codeset 项目目录 | 成功，无错误输出 |
| 7 | `find seed-assets/codesets ... && find /home/.../codesets ... && du -sch /home/.../codesets` | 验证迁移后的仓库占位、外部目录数量和大小 | 仓库内仅 `.gitignore/.gitkeep`；外部 41 个目录；总量约 15G |
| 8 | `comm -3 <(grep ... seed-assets/codesets.manifest) <(find /home/.../codesets ...)` | 对账 manifest 与外部目录 | 无差异输出 |
| 9 | `gofmt -w internal/bootstrap/seed_assets.go internal/bootstrap/seed_assets_test.go` | 格式化 Go 代码 | 成功 |
| 10 | `go test ./internal/bootstrap -run SeedAssets -count=1` | 验证 seed manifest 行为 | 通过 |
| 11 | `docker compose -f deployments/docker-compose.yml config --quiet` | 验证主 compose 语法 | 通过 |
| 12 | `docker compose -f deployments/docker-compose.perf.yml config --quiet && docker compose -f deployments/docker-compose.doctmpl-verify.yml config --quiet && docker compose -f deployments/docker-compose.test-stack.yml config --quiet && docker compose -f deployments/docker-compose.csui.yml config --quiet` | 批量验证 compose | 失败；`test-stack` 单文件缺少依赖服务，属于既有组合式使用方式 |
| 13 | `docker compose -f deployments/docker-compose.perf.yml config --quiet` | 单独验证 perf compose | 通过 |
| 14 | `docker compose -f deployments/docker-compose.doctmpl-verify.yml config --quiet` | 单独验证 doctmpl compose | 通过 |
| 15 | `docker compose -f deployments/docker-compose.test-stack.yml config --quiet` | 验证 test-stack 单文件 | 失败；需要与 `docker-compose.test-deps.yml` 组合 |
| 16 | `docker compose -f deployments/docker-compose.csui.yml config --quiet` | 单独验证 csui compose | 通过 |
| 17 | `docker compose -f deployments/docker-compose.test-deps.yml -f deployments/docker-compose.test-stack.yml config --quiet` | 按项目脚本方式验证 test-stack 组合 | 通过 |
| 18 | `go test ./internal/bootstrap -count=1` | 完整验证 bootstrap 包测试 | 通过 |
| 19 | `docker compose -f deployments/docker-compose.yml config \| rg -n "/app/seed-assets"` | 确认解析后的主栈挂载目标 | 包含 `/app/seed-assets` 与 `/app/seed-assets/codesets` |
