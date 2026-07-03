# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git status --short --branch && find seed-assets -maxdepth 3 ...` | 确认工作区和 seed-assets 当前形态 | 工作区干净；articles/diagrams/skills 仅有 `.gitkeep` |
| 2 | `rg -n "seed-assets\|CS_SEED_ASSETS\|..." ...` | 定位现有 seed 逻辑和 compose 挂载 | 确认只有 codesets 已接入 `seed_assets.go`，其它类型尚未导入 |
| 3 | `sed -n ... seed-assets/open-source-databases.md` / `rg open-source-databases` | 判断根目录 Markdown 是否应迁移 | 判断为 codeset 语料清单文档，保留在仓库内 |
| 4 | `date +%Y%m%d%H%M` | 生成 task id | `202607030412` |
| 5 | `find seed-assets/{articles,diagrams,skills} ...` | 确认三类目录真实内容 | 均仅有 `.gitkeep` |
| 6 | `apply_patch` | 新增三类 manifest、三类占位 `.gitignore`，更新 README | 成功 |
| 7 | `mkdir -p /home/.../Data/code-scalpel-seed-assets/{articles,diagrams,skills}` | 创建外部真实资产目录 | 成功 |
| 8 | `apply_patch` | 更新 5 个 compose 文件的三类外部挂载 | 成功 |
| 9 | `gofmt -w internal/bootstrap/seed_assets.go && go test ./internal/bootstrap -run SeedAssets -count=1` | 格式化并验证 seed-assets 单测 | 通过 |
| 10 | `find seed-assets/articles seed-assets/diagrams seed-assets/skills ... && find /home/.../code-scalpel-seed-assets ...` | 验证仓库占位目录和外部根目录 | 仓库内三类目录仅 `.gitignore/.gitkeep`；外部根目录包含四类子目录 |
| 11 | `docker compose -f ... config --quiet` | 验证主栈、perf、doctmpl、csui、test-stack 组合 compose | 全部通过 |
| 12 | `go test ./internal/bootstrap -count=1` | 完整验证 bootstrap 包测试 | 通过 |
| 13 | `docker compose -f deployments/docker-compose.yml config \| rg -n "/app/seed-assets"` | 确认主栈解析后的挂载目标 | 包含 seed-assets 根目录和四类子目录 |
| 14 | `git diff --check && git status --short` | 提交前检查空白错误和变更范围 | 无空白错误；变更范围符合预期 |
| 15 | `git diff --stat && git diff ...` | 审查主要 diff | 仅涉及 compose、README、seed 注释和新增 manifest/占位规则 |
