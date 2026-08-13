# 验证记录

task-id：`202608130851-source-runtime-boundary`

- Code Scalpel 容器在两次移动前后均为 0；没有运行中或停止残留的目标容器。
- 测试语料最终位于 `BUILD/projs/code-scalpel/fixtures/seed-assets/`，约 15 GiB、505,610 个普通
  文件、37 个 Git 根；目录 device/inode 为 `64768:5243555`，证明同盘原子移动没有复制第二份。
- Aranya 的 `data/code-scalpel-seed-assets` 不存在，且不是软链接。
- 五份 Compose 的 `CS_SEED_ASSETS_HOST_DIR` 默认值均直接指向 BUILD，挂载均为 `read_only`。
- `bash -n` 覆盖路径、Compose、ops 和验收脚本；`scripts/test-deployment-paths.sh` 通过，证明
  BUILD 项目边界、缺失 fixture、软链接逃逸和 Aranya 可写 bind 均 fail-closed。
- fixture 内发现一个未跟踪的旧绝对 `pg_wal` 链接，指向已不存在的 Aranya 旧路径。真实 WAL
  目录和 2 个文件均在同一 BUILD 任务目录；已将真实目录原子移动到 `pgdata/pg_wal/`，现在是
  33 MiB 实体目录，没有重建链接或丢失文件。
- CodeJym 的五个容器应用户要求全部停止；停止记录仍保留，运行中数量为 0。
