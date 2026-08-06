# 05 交付：Profile Card 与文轨合一——已闭环

## 变更
- readme 概念退役：轨道/job_type/handler/文件名/文案全链路更名 profile，幂等迁移落库（live 已执行）。
- 唯一管线：两段式证据管线（确定性图谱证据 + 范式注入 + fail-closed）；profilecard 旧 agent 生成链整体删除（regenerate/cancel、lifecycle、profile-card.md、旧 skill seed）。
- Space 读最新 profile 产物，状态透传；四轨手动重跑 API（owner 鉴权/版本选择/in-flight 冲突拒绝）。
- 概览页产物状态四格（知识图谱=分析+布局双齐、Profile Card、术语册、架构图；enrich 退出用户视野、失败并入图谱细节）+ 每格重跑；术语册页旧状态条移除。
- ADR 0020 增补合一决策节。

## 执行方式
Opus 起头（用户指定）→ 额度告急移交 codex 接力（修正 rerun orchestrator 未注入、版本选择错误两处前任 bug）→ 状态条单独一趟 codex → Claude 审/commit/部署/验收。

## 闭环结论
全部目标达成，live 症状级验证通过（04 文档）。验证中额外根修 1 个缺表 bug，登记 4 个打磨项进池子。
