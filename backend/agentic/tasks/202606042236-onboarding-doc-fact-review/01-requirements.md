# 需求分析

本任务目标是对 `docs/onboarding/前端篇.md`、`docs/onboarding/后端篇.md` 做逐行事实核查，并顺带扫描 `docs/onboarding/README.md`，找出与源码不符、无源码支撑或 file:line 引用错误的内容。

非目标：不修改三份被审文档，不运行 Docker，不触碰运行中服务，不提交 Git commit。

验收标准：产出 `docs/onboarding/_codex-review.md`，每条问题包含严重度、文档位置、问题说明、源码证据和建议修正；末尾列出已核实属实的关键断言。执行过的搜索与核验命令记录到 `commands.md`。
