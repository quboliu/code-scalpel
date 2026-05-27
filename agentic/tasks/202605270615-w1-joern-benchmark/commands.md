# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `rg --files ...` | 确认 ADR、fixture zip、调研文档和兄弟任务存在 | 成功 |
| 2 | `git status --short` | 确认工作树已有未跟踪任务目录，避免误改用户内容 | 成功 |
| 3 | `java -version` | 检查 host Java 版本 | host 仅有 Java 11，不满足 JDK 21 |
| 4 | `curl https://docs.joern.io/installation/` | 查 Joern 官方安装要求和安装方式 | 成功，官方文档说明可用预构建 joern-cli |
| 5 | `curl https://cpg.joern.io/` | 查 Joern CPG schema 作为 mapping 参考 | 成功 |
| 6 | `sed -n docs/adr/0004...` | 读取 ADR-0004 当前词表 | 成功 |
| 7 | `curl GitHub releases API / Adoptium API` | 固定 Joern v4 和 JDK 21 版本 | 成功，Joern v4.0.548、Temurin jdk-21.0.11+10 |
| 8 | `chmod +x install.sh bench.sh` | 赋予 benchmark 脚本执行权限 | 成功 |
| 9 | `./install.sh` | 安装 pinned Temurin JDK 21 和 Joern v4.0.548，并测 Joern help 启动时间 | 成功：INSTALL_SECONDS=227.169，JOERN_HELP_STARTUP_SECONDS=0.180 |
| 10 | `joern-export --help / javasrc2cpg --help / rust2cpg --help / c2cpg.sh --help` | 确认 Joern v4.0.548 实际 CLI 参数和 frontend 列表 | 成功：修正 bench.sh 使用位置参数 CPG、rust2cpg、c2cpg.sh |
| 11 | `./bench.sh` | 准备 spring-core、tokio、cpp-mini fixture 并运行 Joern benchmark | running |
| 12 | `./bench.sh` | 准备 spring-core、tokio、cpp-mini fixture 并运行 Joern benchmark | completed |
| 11 | `./bench.sh` | 首次运行 benchmark | 失败：系统无 /usr/bin/time，三项 analyze exit_code=127，未生成 CPG |
| 12 | `patch bench.sh custom /proc sampler + tokio path` | 替代缺失的 /usr/bin/time，并修正 tokio 解压目录 | 成功 |
| 13 | `./bench.sh` | 准备 spring-core、tokio、cpp-mini fixture 并运行 Joern benchmark | running |
| 14 | `patch bench.sh joern-export output dir handling` | 修正 joern-export 输出目录必须不存在，并允许单项导出失败后继续后续 fixture | 成功 |
| 15 | `./bench.sh` | 准备 spring-core、tokio、cpp-mini fixture 并运行 Joern benchmark | running |
| 16 | `./bench.sh` | 准备 spring-core、tokio、cpp-mini fixture 并运行 Joern benchmark | completed |
| 15 | `patch bench.sh csv filename patterns + spring --repr=cpg fallback` | 修正 neo4jcsv 统计规则，并在 --repr=all 失败时保留 CPG CSV fallback | 成功 |
| 16 | `./bench.sh` | 准备 spring-core、tokio、cpp-mini fixture 并运行 Joern benchmark | running |
| 17 | `./bench.sh` | 准备 spring-core、tokio、cpp-mini fixture 并运行 Joern benchmark | completed |
| 16 | `joern-export spring --repr=ast/cpg14/cfg` | 验证 spring-core 是否可用其它 repr 导出 neo4jcsv | 失败：三种 repr 均触发同一 METHOD_REF REF schema violation |
| 17 | `patch bench.sh data row count + /proc race handling` | 修正 neo4jcsv data 文件行数统计，并避免采样器进程退出竞争噪声 | 成功 |
| 18 | `./bench.sh` | 准备 spring-core、tokio、cpp-mini fixture 并运行 Joern benchmark | running |
| 19 | `./bench.sh` | 准备 spring-core、tokio、cpp-mini fixture 并运行 Joern benchmark | completed |
| 20 | `patch bench.sh csv.reader record counting` | 用 Python csv.reader 处理 quoted newline，重算 CSV NodeType / EdgeType 频次 | 成功 |
| 21 | `./bench.sh` | 准备 spring-core、tokio、cpp-mini fixture 并运行 Joern benchmark | running |
