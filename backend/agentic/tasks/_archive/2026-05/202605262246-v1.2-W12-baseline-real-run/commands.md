# commands.md — W12 docker baseline 真跑

| 序号 | 命令 | 用途 | 结果 |
|---|---|---|---|
| 1 | `docker image inspect cs-spike-{java,rust}:v1.2` | 镜像 cache 检查 | 两个都 cached ✓ |
| 2 | `bash scripts/spike-java-e2e.sh` | Java e2e + 落 baseline | snapshot 写入；脚本 exit 1（NT < 12）|
| 3 | `bash scripts/spike-rust-e2e.sh` | Rust e2e + 落 baseline | snapshot 写入；脚本 exit 1（NT < 10）|
| 4 | `jq` 统计 NT/ET unique 数 | 实测对比 mock | Java 7/4，Rust 9/4 |
| 5 | Write 01/05/commands docs | task 文档 | ✅ |
| 6 | `git add` baselines + task docs | sub-commit 准备 | 进行中 |
