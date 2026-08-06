# 01 需求分析 — worktree 内 root 卷残留纪律落盘

## 背景

清理废弃 feat 分支时，删 `fix/doc-generation-chatty-output` worktree 报 `git worktree remove: Permission denied`：worktree 内 `deployments/.data/server-memories` 是 root 拥有（隔离/验证栈以 root 容器 + 仓库相对 bind mount `./.data` 写出），非 root 当前用户删不动，只能 `sudo rm -rf` 收尾。

用户要求：把规避方案与纪律落实到 `AGENTS.md`（= `CLAUDE.md`），防止后续再犯。

## 目标

- 在工程纪律主索引 `AGENTS.md` 写入硬规则（铁律一行 + 索引），杜绝 worktree 内产生 root-owned 残留。
- 详情下放 `docs/engineering/docker.md`，经验条目进 `docs/engineering/iron-rules.md`（带 Why + How to apply），遵循仓库「主索引留规则、详情下放」的分层约定。

## 非目标

- 不在本任务改造现有 `docker-compose.*-verify.yml` 的数据卷（另立任务，P 级，含回滚）。

## 影响范围

纯文档：`AGENTS.md`、`docs/engineering/docker.md`、`docs/engineering/iron-rules.md`。不涉及代码 / 部署配置变更。

## 验收

- AGENTS.md「Docker 资源约束」含第四条 + Git 工作流含 worktree 生命周期纪律。
- docker.md 有「worktree 内绝不落 root 卷（规避方案）」小节。
- iron-rules.md §8.4 成条，带 Why（真实事故）+ How to apply。
- 三处互相交叉引用，与既有 §5.4 / 测试体系「隔离栈用完即焚」一致不冲突。
