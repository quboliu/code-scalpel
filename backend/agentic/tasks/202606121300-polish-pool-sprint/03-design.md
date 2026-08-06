# 03 执行单：四 worktree 并行，codex 主力

| 包 | worktree 分支 | 足迹 | 主力 |
| --- | --- | --- | --- |
| A | feat/polish-lexicon-chip | web 前端 lexicon 页 | codex |
| B | feat/polish-doc-diagram-harness | pkg/artifact（文/表轨）+ prompts | codex |
| C | feat/polish-layout-instrumentation | web graph V2 + pkg/graph/layout + layout API | codex |
| D | feat/polish-small-bundle | pkg/api(cody/qa)、迁移、pkg/lexicon、pkg/events | codex |

约束：worktree 建在仓库父目录；codex 不跑 git/docker/compose；Claude 审 diff、commit、合并、部署、live 验收。设计依据：ADR 0019/0020/0021/0022 既有决策，无新增 ADR（均为既有设计的打磨与收口）。
