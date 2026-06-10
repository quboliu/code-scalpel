# 05 交付总结与闭环 — worktree 内 root 卷残留纪律落盘

## 结论

已闭环。把「worktree 内绝不落 root 卷」纪律 + 四档规避方案落实到三处，遵循仓库分层约定（主索引留规则、详情下放、经验进 iron-rules）。

## 变更内容

1. **`AGENTS.md`**
   - 「Docker 资源约束」最硬三条 → **四条**，新增第四条：数据卷绝不落 worktree 内相对路径 bind mount，必须 named volume / worktree 外绝对路径 / tmpfs（优先 `scripts/test-stack.sh`），附真实事故。
   - 「Git 工作流（概要）」新增 worktree 生命周期纪律：worktree 内绝不跑会落 root 卷的 compose；删 worktree 前先 `docker compose down -v` 停栈带卷再 `git worktree remove`。
2. **`docs/engineering/docker.md`**：新增「worktree 内绝不落 root 卷（规避方案）」小节——症状 / 根因 / 四档规避（数据别落 worktree → 容器以宿主 UID → 流程纪律 → sudo 兜底）+ 现有 verify compose 待改造遗留。
3. **`docs/engineering/iron-rules.md`**：新增 §8.4「worktree 内绝不落 root 卷，否则删 worktree 被 Permission denied」，带 Why（2026-06-10 真实事故）+ How to apply，交叉引用 §5.4 与 docker.md。

## 关键决策

- 规避方案优先级：① 数据别落 worktree（named volume / worktree 外绝对路径 / tmpfs，最干净）→ ② 容器 `user: ${UID}:${GID}`（适合 app 容器，DB 类不一定吃）→ ③ 删前 `down -v` 流程纪律 → ④ `sudo rm` 兜底。
- 现有 `docker-compose.*-verify.yml`（cody/studio/doctmpl）仍是 `./.data-*` 相对 bind，标注为待改造遗留，另立 P 级任务，不在本任务范围。

## 验证

文档自洽性核对：四条规则编号正确、三处交叉引用路径有效、与既有 §5.4「codex 不碰 live stack」及测试体系「隔离栈用完即焚」一致不冲突。豁免任务（纯文档）无构建/部署验证。
