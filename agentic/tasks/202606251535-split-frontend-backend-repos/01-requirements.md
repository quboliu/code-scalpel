# 01 需求分析

## 背景

用户要求在重构可以结束后执行前后端仓库隔离：

- 保留当前 `code-scalpel` 本地仓库不变。
- 保留当前 `quboliu/code-scalpel` 远端仓库不变。
- 在 `/home/quboliu/WorkSpace/Aranya/ResumeProj/00-代码手术刀/` 下新建前端仓库和后端仓库。
- 前端仓库和后端仓库都要创建本地仓库与远端仓库。

`doccreation` 后端重构阶段已通过收尾审计和完整部署验收，满足进入拆仓阶段的前置条件。

## 目标

- 创建本地目录：
  - `/home/quboliu/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel`
  - `/home/quboliu/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel`
- 创建 GitHub private 远端：
  - `quboliu/code-scalpel`
  - `quboliu/code-scalpel`
- 前端仓库将当前 `web/app` 提升为仓库根。
- 后端仓库导出当前仓库除 `web/app` 以外的已跟踪文件。
- 不复制 `node_modules`、`.next`、`.data`、运行缓存、未跟踪敏感文件。
- 不修改或删除当前 `code-scalpel` 仓库和远端。
- 严格遵守用户纪律：不执行任何删除仓库、删除 `.git`、删除 worktree、删除远端、删卷或清理式重置命令。

## 非目标

- 不迁移完整 Git 历史；本次先创建拆分后的独立初始仓库快照。
- 不重写部署拓扑，不在新仓库里即时改 compose 适配。
- 不处理 npm audit、Node engine warning 或前端 lint warning。
- 不删除原仓库中的前端目录或后端目录。

## 用户故事

- 作为维护者，我希望当前单仓库保持不变，同时得到可独立 clone / push 的前端仓库和后端仓库。
- 作为后续重构者，我希望两个新仓库不带本地构建产物和运行数据，避免从一开始污染历史。

## 输入输出

- 输入：当前 `main` 已提交快照。
- 输出：两个本地 Git 仓库、两个 GitHub private 远端、初始提交、推送完成记录。

## 影响范围

- 当前仓库仅新增本任务文档。
- 父目录新增两个 sibling 本地仓库。
- GitHub 新增两个 private 远端仓库。

## 约束

- 不执行任何删除仓库或清理类命令。
- 使用 `git archive HEAD` 导出已跟踪内容，避免未跟踪产物进入新仓库。
- 远端 visibility 与原仓库一致，使用 private。
- 新仓库 commit message 可不带本仓库 task footer，但当前仓库记录必须带 `task:`。

## 风险

- 后端仓库初始快照排除 `web/app` 后，原 `deployments/docker-compose.yml` 中 frontend service 仍引用缺失路径；这属于后续部署拓扑重构，不在本任务中修改。
- 前端仓库独立后默认 API 地址仍按现有环境变量配置使用。
- 若 GitHub 仓库创建失败，必须停止并记录，不得改动当前原仓库远端。

## 验收标准

- 两个本地目录存在且各自有 `.git`。
- 两个远端仓库存在且可访问。
- 两个本地仓库均有初始提交。
- 两个本地仓库 `git status --short --branch` 干净。
- 两个远端均已推送 `main`。
- 当前 `code-scalpel` 仓库工作区最终干净并推送本任务文档。
