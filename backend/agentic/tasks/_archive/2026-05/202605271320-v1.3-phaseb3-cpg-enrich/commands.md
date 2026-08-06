# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed -n '1,220p' agentic/tasks/202605271320-v1.3-phaseb3-cpg-enrich/brief.md` | 读取 Phase B3 spec | 成功 |
| 2 | `sed -n '1,220p' agentic/tasks/202605270615-w1-joern-benchmark/02-cpg-to-adr-mapping.md` | 读取 Joern CPG 到 ADR mapping | 成功 |
| 3 | `sed -n '1,220p' CLAUDE.md` | 读取仓库工程纪律 | 成功 |
| 4 | `sed -n '1,220p' agentic/tasks/202605270615-w1-joern-benchmark/cpg-to-ir.sc` | 读取脚本前半部分 | 成功 |
| 5 | `sed -n '221,620p' agentic/tasks/202605270615-w1-joern-benchmark/cpg-to-ir.sc` | 读取脚本转换主体 | 成功 |
| 6 | `sed -n '1,240p' agentic/tasks/202605270615-w1-joern-benchmark/cpg-to-ir-test.sh` | 读取 tokio fixture 验证脚本 | 成功 |
| 7 | `ls -la agentic/tasks/202605271320-v1.3-phaseb3-cpg-enrich` | 查看任务目录现状 | 成功，仅有 `brief.md` |
| 8 | `rg -n "edgeAllowed|CALLS|IMPORTS|inheritsFrom|parameterTypes|methodReturnType|EVAL_TYPE|REACHING_DEF|dedup|enclosingCallable" agentic/tasks/202605270615-w1-joern-benchmark/cpg-to-ir.sc` | 搜索现有转换和 dedup 位置 | 成功 |
| 9 | `sed -n '1,180p' docs/adr/0004-vocabulary-domain-range.yaml` | 核对 ADR-0004 domain / range | 成功 |
| 10 | `find agentic/tasks/202603100322-_template -maxdepth 1 -type f -print` | 查看任务文档模板 | 成功 |
| 11 | `sed -n '1,160p' agentic/tasks/202603100322-_template/01-requirements.md` | 读取需求模板 | 成功 |
| 12 | `sed -n '1,160p' agentic/tasks/202603100322-_template/03-design.md` | 读取设计模板 | 成功 |
| 13 | `apply_patch` | 创建 `01-requirements.md`、`02-current-state.md`、`03-design.md`、`commands.md` | 成功 |
| 14 | `git status --short` | 查看工作区基线 | 成功，发现任务目录未跟踪、`codex-output.log` 未跟踪 |
| 15 | `./cpg-to-ir-test.sh /tmp/tokio-ir-b3-before.bin` | 尝试跑旧版 tokio baseline | 失败/中止；当前目录缺 `joern-cli`，脚本触发重新下载 Joern，下载 2GB 包预计一小时以上 |
| 16 | `pkill -f 'cpg-to-ir-test.sh /tmp/tokio-ir-b3-before.bin\|curl -L https://github.com/joernio/joern' \|\| true` | 中止过慢的重复 Joern 下载 | 成功，baseline 命令终止 |
| 17 | `sed -n '390,560p' agentic/tasks/202605270615-w1-joern-benchmark/cpg-to-ir.sc` | 定位待修改区域 | 成功 |
| 18 | `apply_patch` | 修改 `cpg-to-ir.sc`，增加 AST children、索引和 property-derived edge 推导 | 成功 |
| 19 | `sed -n '330,620p' agentic/tasks/202605270615-w1-joern-benchmark/cpg-to-ir.sc` | 复查修改片段 | 成功 |
| 20 | `rg -n "cpg_inferred\|uniqueIndex\|normalizedType\|typeByFullName\|CALL.methodFullName\|METHOD.parameterTypes" agentic/tasks/202605270615-w1-joern-benchmark/cpg-to-ir.sc` | 搜索新增逻辑位置 | 成功 |
| 21 | `command -v scalac \|\| true` | 检查是否可用本地 Scala 编译器 | 成功，无 `scalac` |
| 22 | `command -v scala \|\| true` | 检查是否可用本地 Scala runner | 成功，无 `scala` |
| 23 | `git diff -- agentic/tasks/202605270615-w1-joern-benchmark/cpg-to-ir.sc` | 复查脚本 diff | 成功 |
| 24 | `test -x .../joern-install/jdk-21.0.11+10/bin/java && echo java-ok \|\| echo java-missing` | 检查当前目录 JDK 安装情况 | 成功，`java-ok` |
| 25 | `test -f .../metrics/install.env && echo install-env-ok \|\| echo install-env-missing` | 检查安装环境文件 | 成功，`install-env-ok` |
| 26 | `test -x .../joern-install/joern-cli/joern && echo joern-ok \|\| echo joern-missing` | 检查当前目录 Joern CLI | 成功，`joern-missing` |
| 27 | `cat agentic/tasks/202605270615-w1-joern-benchmark/metrics/install.env` | 查看 Joern 安装环境来源 | 成功，发现指向另一个 `code-scalpel` worktree 的可用安装 |
| 28 | `test -x /home/.../code-scalpel/.../joern-cli/joern && echo other-joern-ok \|\| echo other-joern-missing` | 检查另一个 worktree 的 Joern | 成功，`other-joern-ok` |
| 29 | `test -x /home/.../code-scalpel/.../joern-cli/rust2cpg && echo other-rust2cpg-ok \|\| echo other-rust2cpg-missing` | 检查另一个 worktree 的 rust2cpg | 成功，`other-rust2cpg-ok` |
| 30 | `git status --short --ignored agentic/tasks/202605270615-w1-joern-benchmark/joern-install agentic/tasks/202605270615-w1-joern-benchmark/work \| head -40` | 确认可复用安装目录是否被 git 忽略 | 成功，`joern-install/` 为 ignored |
| 31 | `ln -s /home/.../code-scalpel/.../joern-cli agentic/tasks/202605270615-w1-joern-benchmark/joern-install/joern-cli` | 用 ignored symlink 复用已有 Joern 安装，避免重复下载 | 成功 |
| 32 | `./cpg-to-ir-test.sh /tmp/tokio-ir-b3.bin` | 第一次跑新版 tokio 验证 | 成功但未达标；仍为 `edge_types=6`，说明新增逻辑未命中实际属性 |
| 33 | `apply_patch /tmp/joern-property-dump.sc` | 创建临时 Joern 诊断脚本，查看节点 label / property | 成功 |
| 34 | `joern --script /tmp/joern-property-dump.sc --param cpgPath=.../work/tokio/cpg.bin` | 诊断 tokio CPG 节点属性 | 成功；发现 Rust CPG 有 `CALL=17742`、`METHOD=3064`、`METHOD_PARAMETER_IN=711`、`TYPE_DECL=672`，但 no-arg getter 未返回属性 |
| 35 | `apply_patch /tmp/joern-method-dump.sc` | 创建临时 Joern 方法/属性诊断脚本 | 成功 |
| 36 | `joern --script /tmp/joern-method-dump.sc --param cpgPath=.../work/tokio/cpg.bin` | 查看 `CALL` 节点方法与 `propertiesMap` | 成功；确认属性在 `propertiesMap`，key 为 `METHOD_FULL_NAME` / `TYPE_FULL_NAME` 等 |
| 37 | `apply_patch` | 修改 `Reflect.first`，加入 `propertiesMap` + camelCase 到 SCREAMING_SNAKE_CASE fallback | 成功 |
| 38 | `./cpg-to-ir-test.sh /tmp/tokio-ir-b3.bin` | 第二次跑新版 tokio 验证 | 成功；达到 `edge_types=10`，但发现 BasicBlock 名称因 `typeFullName=ANY` 退化 |
| 39 | `git show HEAD:agentic/tasks/202605270615-w1-joern-benchmark/cpg-to-ir.sc > /tmp/cpg-to-ir-before.sc` | 导出修改前脚本用于旧版对比 | 成功 |
| 40 | `joern --script /tmp/cpg-to-ir-before.sc --param cpgPath=.../work/tokio/cpg.bin --param outPath=/tmp/tokio-ir-b3-before.bin --param language=rust` | 跑旧版脚本 baseline | 成功；旧版 `nodes=53409 edges=58246 edge_types=6` |
| 41 | `apply_patch` | 收窄 IR node `fullName` fallback，避免普通节点用 `typeFullName=ANY` 作为名称 | 成功 |
| 42 | `./cpg-to-ir-test.sh /tmp/tokio-ir-b3.bin` | 最终 tokio 验证 | 成功；新版 `nodes=53409 edges=61364 edge_types=10`，新增 `CALLS=2374` / `ACCEPTS=124` / `RETURNS=148` / `FIELD_OF_TYPE=473` |
| 43 | `find agentic/tasks/202605270615-w1-joern-benchmark/work -maxdepth 3 -type f -name 'cpg.bin' -print` | 查看可用 cached CPG | 成功，仅有 tokio CPG |
| 44 | `git diff --stat` | 查看最终改动统计 | 成功，`cpg-to-ir.sc` 改动 1 文件 |
| 45 | `git status --short` | 查看最终工作区 | 成功，脚本修改、本任务目录未跟踪、`codex-output.log` 未跟踪 |
| 46 | `apply_patch` | 创建 `04-verification.md`、`05-delivery.md` 并补全 `commands.md` | 成功 |
| 47 | `nl -ba agentic/tasks/202605270615-w1-joern-benchmark/cpg-to-ir.sc \| sed -n ...` | 获取最终代码行号用于交付说明 | 成功 |
| 48 | `git status --short` | 最终确认工作区 | 成功，未 git commit |
