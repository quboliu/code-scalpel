# 命令与工具记录

本次为只读源码评估加文档交付。相似的 `rg`/定点阅读合并记载；未运行 Docker、生产请求或业务写入。测试均在 `backend/` 下运行，使用本机 Go 1.27.0，项目声明为 1.25.11。

| 序号 | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | `git rev-parse HEAD`、`git status --short`、分支/remote/追踪分支检查 | 固定评估基线、保护既有改动 | HEAD 为 `2682d602a72b0cdeba8812d0bae3fd6b843f0d4a`；main；两项既有未跟踪内容不触碰 |
| 2 | `rg --files`、`rg -n`、`sed`、`nl -ba` | 检索 AGENTS、CONTEXT、ADR、测试指南、queue/worker/graph/agent/asset/routine/upload/migrate/perf 的实现及测试 | 定点走查；证据详见主报告 S01–S21；部分广泛文件列举输出截断，后用精确路径定位 |
| 3 | 读取架构评估、其语言/HTML 参考、环境 setup、Obsidian skills | 遵循评估、分工和笔记约定 | 项目已有 Agent skills 配置，不新增配置；用户指定 vault 路径优先 |
| 4 | `collaboration.spawn_agent`，三个只读 terra 分工 | 队列/存储、安全、性能审查 | 未改文件、未启动服务；主代理核验关键查询/控制流后整合 |
| 5 | `git diff c1125958..HEAD --` 指定 queue/worker/graph 文件、`git show c1125958` 指定旧评估 | 区分历史已知风险 | 子代理确认关键文件未变化；不把双写问题说成首次发现 |
| 6 | 本地书籍 `rg`/`sed`/`nl` | DDIA 事务、fencing、派生数据、幂等、演进；Systems Performance USE/RED/排队/benchmark | 在报告 B01–B07 列明具体位置；没有复制长段书籍原文 |
| 7 | `web.run` 搜索/查阅 PostgreSQL locking、Go pipelines、OWASP authorization、Google SRE overload | 核验外部技术原则 | 报告使用官方/原作者来源并给出链接，不用网页替代本地实现证据 |
| 8 | `GOTOOLCHAIN=local GOMAXPROCS=4 go test -p 2 -count=1 ./pkg/queue ./pkg/worker ./pkg/routine/... ./pkg/agent ./pkg/agent/contextmanager ./pkg/composerctx ./pkg/api/doccreation ./pkg/api/doccollection ./pkg/assets` | 核心包回归基线 | 通过；10 个包 |
| 9 | `GOTOOLCHAIN=local GOMAXPROCS=4 go test -p 2 -tags=integration -run '^$' ./tests/integration/...` | 仅检查集成测试编译，不连接依赖 | 失败：migration_test.go:122 的 MigrateDiagramSetPublishedVersion，:173–174 的 DocumentTemplate/DocumentTemplateVersion 未定义 |
| 10 | `GOTOOLCHAIN=local GOMAXPROCS=4 make gate` | 统一后端质量门 | 失败：Go 版本同步阶段通过，随后 onboarding/前端篇.md 两处 Workbench 命中不在 allowlist；后续门未执行 |
| 11 | `GOTOOLCHAIN=local GOMAXPROCS=4 go test -race -p 2 -count=1 ./pkg/queue ./pkg/worker ./pkg/routine/... ./pkg/agent/contextmanager` | 定向进程内竞争检查 | 通过；5 个包；不替代跨进程/数据库故障实验 |
| 12 | `git config --get core.hooksPath`、读取已有 pre-push 脚本 | 检查提交约束 | core.hooksPath 未设置，命令返回 1；未更改配置、未使用 no-verify |
| 13 | `apply_patch` | 新建主报告、本目录交付/命令文件、临时 HTML | 仅文档；未修改源码；后续文档勘误也用 apply_patch |

## 最后核验与 Git 结果

| 序号 | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 14 | Node 只读检查主报告 headings/wikilink anchors/source paths | 验证导航及源码引用路径 | 54 个标题、12 个锚点、48 个显式源码路径均通过；主报告 578 行 |
| 15 | `xdg-open /tmp/architecture-review-202609252300.html` | 尝试打开临时 HTML 候选报告 | 退出 3；当前无浏览器/可用打开方法，文件生成不受影响 |
| 16 | `git diff --check`、`git status`、`git fetch origin` | 文档差异和远端检查 | 初步空白检查通过；没有混入原有未跟踪文件；完整主报告仅进入用户知识库 |
| 17 | `git check-ignore -v` | 检查任务文档的提交范围 | 原 task slug 含 interview，被 local-only 规则忽略；以 apply_patch 将本轮两份文件移到纯技术任务 slug，删除其中个人面试准备描述；不强制加入被忽略的求职材料，不修改 gitignore |
| 18 | `git add --` 指定文档、`git diff --cached --check`、`git diff --cached --stat` | 精确核验提交范围 | 本仓仅两份交付记录，知识库仅主报告；均无空白错误；Obsidian 自行修改的两份配置不纳入 |
| 19 | 两仓库 `git fetch origin` | 更新远端跟踪状态 | 本仓成功；知识库首次失败（SSH 443 连接被关闭），不修改 remote/SSH 配置，提交后再正常尝试推送 |
| 20 | 两仓库 `git commit`；本仓 `git push origin HEAD:main` | 提交与推送独立文档 | 本仓提交 `a266d636` 已推送；知识库主报告提交 `32435d39` 已创建 |
| 21 | 知识库 `git push origin HEAD:main`；随后 `git push origin 32435d39:refs/heads/main` | 推送主报告，重试时限定本次提交 | 两次均失败：`Connection closed by 198.18.0.205 port 443`；没有修改 remote/SSH 配置，没有 force/no-verify |
| 22 | `git log --name-only '@{u}..HEAD'`、特定 Git/SSH 配置只读检查 | 排除混入并发 Obsidian 自动提交 | 发现主报告之后的自动备份 `beb3ecc0`，因此重试仅指定 `32435d39`；没有回退、改写或暂存用户配置 |

本命令记录最后以独立文档提交归档，并正常尝试推送；不更改已推送历史。既有全质量门失败已如实报告，不通过修改无关文件消除错误，也不声称本次评估修复了代码风险。主报告已完成但其知识库远端同步受到上述 SSH 问题阻断，应在用户环境网络恢复后重试。
