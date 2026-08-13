# 现状分析

task-id：`202608130851-source-runtime-boundary`

- `BUILD/projs/code-scalpel/fixtures/seed-assets/codesets/` 约 15 GiB、包含 37 个 `.git` 仓库；
  它是只读 bootstrap/测试语料，不是 Code Scalpel 开发源码。
- 由于一度按“文件形态”而非“用途”分类，该目录曾短暂原子移动到 Aranya。用户澄清后已立即
  原子移回 BUILD；两次移动保持同一 inode，未产生副本。
- Code Scalpel 容器始终为 0。五份 Compose 文件只读挂载该 BUILD 目录为 `/app/seed-assets`。
- `scripts/deployment-paths.sh` 将 `CS_SEED_ASSETS_HOST_DIR` 纳入固定 Code Scalpel BUILD 边界。
- 工作树还包含前一项 BUILD 迁移产生的受控部署改动，以及用户的其他未提交任务资料；后者不得
  被本任务覆盖或清理。
