# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `find agentic/tasks/202605270615-w1-joern-benchmark/joern-install/joern-cli ...` | 查找 brief 指定的 Joern 解压目录 | 失败：当前工作树不存在该目录 |
| 2 | `find agentic/tasks/202605270615-w1-joern-benchmark ...` | 定位 W1 实际落盘文件与忽略目录 | 成功：确认 `joern-install/` 被 `.gitignore` 忽略且当前缺失 |
| 3 | `rg -n '^import |semanticcpg|io\\.joern|io\\.shiftleft' agentic/tasks/202605270615-w1-joern-benchmark/cpg-to-ir.sc` | 检查 IR 脚本依赖 namespace | 成功：显式依赖 `io.shiftleft.semanticcpg.language._` |
| 4 | `docker images --format ... | rg 'code-scalpel-worker-joern|joern|worker'` | 检查现有 worker-joern 镜像 | 成功：现有 `code-scalpel-worker-joern:latest` 显示 6.43GB |
| 5 | `docker ps -a --format ... | rg 'joern|worker|code-scalpel'` | 检查当前运行中的 worker 容器 | 成功：四个 Joern runtime worker 正在运行 |
| 6 | `docker run --rm --entrypoint bash code-scalpel-worker-joern:latest -lc 'find /opt/joern/joern-cli ...'` | 从现有镜像核对 Joern 根目录、`lib/`、`frontends/` 结构 | 成功：确认大头在 `frontends/`，目标 frontend 为 `rust2cpg`、`c2cpg`、`pysrc2cpg` |
| 7 | `docker history --no-trunc code-scalpel-worker-joern:latest` | 检查镜像层大小与 Joern 安装层 | 成功：Joern 安装层约 2.69GB，说明清理需在同层完成 |
| 8 | `docker run --rm --entrypoint bash code-scalpel-worker-joern:latest -lc 'du -xh ...'` | 查看镜像内目录体积分布 | 成功：`/opt/joern/joern-cli` 约 2.6GB，`frontends/` 约 2.4GB |
| 9 | `apply_patch` | 新增 01-03 与初始 commands 文档 | 成功 |
