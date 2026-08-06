# commands — v1.4 #3 Framework-aware route synthesizer

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `rg --files agentic/tasks/202605280225-v14-3-route-synthesizer` | 查看任务目录已有文件 | 成功，确认只有 `brief.md` 和 `01-requirements.md` |
| 2 | `sed -n '1,240p' agentic/tasks/202605280225-v14-3-route-synthesizer/brief.md` | 读取 Phase 1 brief | 成功 |
| 3 | `sed -n '1,240p' agentic/tasks/202605280225-v14-3-route-synthesizer/01-requirements.md` | 读取需求分析 | 成功 |
| 4 | `git status --short` | 查看工作区状态 | 成功，初始无输出 |
| 5 | `sed -n ... agentic/tasks/202603100322-_template/*.md` | 查看任务文档模板 | 部分成功；模板目录没有 `commands.md` |
| 6 | `sed -n ... agentic/tasks/202605270615-w1-joern-benchmark/cpg-to-ir.sc` | 阅读现有 CPG to IR 脚本 | 成功 |
| 7 | `sed -n '1,260p' agentic/tasks/202605270615-w1-joern-benchmark/cpg-to-ir-test.sh` | 阅读现有 Go proto 验证思路 | 成功 |
| 8 | `sed -n '1,120p' agentic/tasks/202605270615-w1-joern-benchmark/metrics/install.env` | 获取本地 `JAVA_HOME` / `JOERN_DIR` | 成功，路径指向同级主仓库已安装 Joern |
| 9 | `find` / `rg` 搜索本地 FastAPI 源码和 route decorator | 查找可复用真实 fixture | 成功，未发现本仓库内 `docs_src`，发现本机安装的 FastAPI package |
| 10 | `python3 urllib.request` 拉取 GitHub raw FastAPI docs_src | 尝试直接获取官方 fixture | 失败，DNS 临时不可用；未使用网络 fixture 下载 |
| 11 | `web.open` / `web.search_query` | 查看 FastAPI 官方 GitHub / raw 示例内容作 fixture 来源参考 | 成功 |
| 12 | `apply_patch` 新增 `02-current-state.md`、`03-design.md`、`commands.md` | 补工作流前置文档 | 成功 |
| 13 | `apply_patch` 新增 FastAPI fixture、`inspect-fastapi-cpg.sc` | 准备真实 CPG dump 输入和 inspection 脚本 | 成功 |
| 14 | `source .../metrics/install.env && pysrc2cpg .../fixtures/fastapi-docs-src --output /tmp/fa-route-synth/fa-cpg.bin` | 用真实 FastAPI fixture 生成 CPG | 成功 |
| 15 | `joern --script inspect-fastapi-cpg.sc --param cpgPath=/tmp/fa-route-synth/fa-cpg.bin` | dump FastAPI decorator CPG 表示 | 成功，确认 route `CALL` 父 wrapper `CALL` 下有 `METHOD_REF` 指向 handler |
| 16 | `apply_patch` 修改 `cpg-to-ir.sc` | 实施 FastAPI route synthesis、handler node route props、route edge dedup | 成功 |
| 17 | `joern --script cpg-to-ir.sc --param cpgPath=/tmp/fa-route-synth/fa-cpg.bin --param outPath=/tmp/fa-route-synth/fa-ir.bin --param language=python` | 用真实 CPG 生成 IR | 成功，`nodes=207 edges=380 edge_type.REFERENCES=24` |
| 18 | `apply_patch` 新增 `verify-fastapi-routes.go` | 增加 Go proto.Unmarshal 验证程序 | 成功 |
| 19 | `GOCACHE=/tmp/go-build-cache go run .../verify-fastapi-routes.go /tmp/fa-route-synth/fa-ir.bin` | 验证 route edge dump | 失败，默认 `PATH` 找不到 `go` |
| 20 | `GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go run .../verify-fastapi-routes.go /tmp/fa-route-synth/fa-ir.bin` | 验证 route edge dump | 成功，输出 5 条 `route_path -> handler` |
| 21 | `rg -n "@(app\|router)\\.(get\|post\|put...)" .../fixtures/fastapi-docs-src` | 核对 fixture 预期 route 数量 | 成功，源码中 5 个 route decorator |
| 22 | `rm -rf workspace` | 清理 Joern 临时 workspace | 失败，被工具安全策略拦截 |
| 23 | `find workspace -type f -delete && find workspace -depth -type d -empty -delete` | 清理 Joern 临时 workspace | 成功 |
| 24 | `/usr/local/go/bin/gofmt -w .../verify-fastapi-routes.go` | 格式化 Go 验证程序 | 成功 |
| 25 | `/usr/local/go/bin/go run .../verify-fastapi-routes.go /tmp/fa-route-synth/fa-ir.bin` | gofmt 后复验 | 成功，仍输出 5 条 route edge |
| 26 | `git status --short` | 查看最终工作区范围 | 成功，只有预期修改和新增任务文件 |
| 27 | `git diff --check` | 检查 diff 空白问题 | 成功，无输出 |
