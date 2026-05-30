# 01 需求分析

## 文档信息

- Task ID: 202605301012-workbench-doc-stage1-regression
- 日期: 2026-05-30
- 任务类型: A 级验证资产建设

## 背景

Stage 1 已推进 `creation-drafts` 删除保护、manual-first 空状态写作和版本查看/对比，但运行级验证仍分散。PRD 测试决策要求前端测试覆盖三栏状态、Live 编辑创建草稿、proposal 预览、接受/拒绝和冲突提示。当前阶段需要先建立可重复的 Workbench Doc 浏览器 smoke，为后续 Stage 1 标准回归提供工具。

## 目标

- 新增 Workbench Doc 专用浏览器 smoke 脚本。
- 脚本能登录、创建测试草稿、写入多版 revision、打开 `/workbench/doc`、选择测试草稿、验证版本查看/对比 UI。
- 脚本保留 manual-first 空状态探测：如果环境无草稿，验证空状态输入控件存在；如果已有草稿，则记录跳过，不阻塞主要回归。
- 不依赖新增后端 API。

## 非目标

- 本轮不要求启动服务栈。
- 本轮不执行完整浏览器 smoke，只做脚本语法检查。
- 不覆盖真实 agent、citation、Space 发布等后续阶段。

## 验收标准

- 新增脚本可通过 `node --check`。
- 脚本参数化 API base / frontend base / Chromium path。
- 脚本失败时返回非 0，便于 CI 或独立栈使用。
