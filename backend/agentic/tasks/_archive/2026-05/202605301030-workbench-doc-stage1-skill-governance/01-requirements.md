# 01 需求分析

## 文档信息

- Task ID: 202605301030-workbench-doc-stage1-skill-governance
- 日期: 2026-05-30
- 任务类型: A 级治理面回归与修复
- 父级矩阵: `agentic/tasks/202605301001-workbench-doc-stage0-matrix/prd-closure-matrix.md`

## 背景

PRD 用户故事 US-35 至 US-38 要求 Doc 专用 skill 在 Tack 可见、按 namespace 管理、系统 doc skill 可复制为私有定制、系统 skill 原件只读。Stage 0 矩阵指出 namespace 展示已有，但“复制系统 doc skill 继承 namespace”和“系统原件只读”仍需专项验证。

## 目标

- 核对当前 agent skill API 是否支持复制系统 skill。
- 确认复制 doc namespace system skill 后，副本继承 namespace。
- 确认系统 skill 原件不可被普通更新路径直接改写。
- 如发现缺口，补后端保护和测试。
- 回填 PRD 矩阵。

## 非目标

- 不实现真实 Doc Agent 执行。
- 不设计完整 skill marketplace。
- 不改变 Tack UI 视觉。

## 验收标准

- 有后端测试证明 doc namespace skill copy 后 namespace 保持 `doc`。
- 有后端测试或代码保护证明 system skill 不能通过 update API 被直接修改。
- 目标 Go 测试通过。
