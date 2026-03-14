# 修改说明：202603112302-studio-artifact-actions-smoke-20260311

## 改了什么

- 扩展了 `scripts/studio-browser-smoke.mjs`
- 为 artifact 详情页补充动作级 smoke
- 新增本任务对应的分析、设计、验证、闭环文档

## 为什么这么改

- 之前的 Studio smoke 只能证明页面可达，不能证明产物交付后的关键动作可用
- artifact 详情页里的反馈、修订、下载是知识生成主链路的高价值动作，必须具备自动化回归保护
- 现有脚本和页面已经具备足够基础，优先扩展现有 smoke 比引入新测试框架更合适

## 改动了哪些文件

- `scripts/studio-browser-smoke.mjs`
- `docs/change/202603112302-studio-artifact-actions-smoke-20260311/01-requirements.md`
- `docs/change/202603112302-studio-artifact-actions-smoke-20260311/02-current-state.md`
- `docs/change/202603112302-studio-artifact-actions-smoke-20260311/03-design.md`
- `docs/change/202603112302-studio-artifact-actions-smoke-20260311/04-verification.md`
- `docs/change/202603112302-studio-artifact-actions-smoke-20260311/05-change-summary.md`
- `docs/change/202603112302-studio-artifact-actions-smoke-20260311/06-closure.md`

## 具体实现说明

### 1. 扩展了浏览器会话能力

新增：

- 通过任意 selector + 文本点击元素
- 按 placeholder 填写 `textarea`
- 按 placeholder 填写 `input`
- 等待页面出现指定文本

并增强：

- 对 `submit` 按钮优先走 `form.requestSubmit()`，提升登录与提交场景稳定性

### 2. 扩展了 artifact detail smoke

新增覆盖：

- 切换 `activity` 标签
- 提交 feedback
- 创建 revision
- 下载 artifact
- 下载 report

### 3. 扩展了结果摘要

在 `studio-smoke-result.json` 中新增：

- artifact detail 基础检查
- artifact action checks
- 每个动作对应的成功 notice

## 是否有配置变更 / 接口变更 / 数据变更

- 无配置变更
- 无接口变更
- 无数据库结构变更

但运行 smoke 会产生业务数据：

- 新增 feedback
- 新增 revision run

## 是否需要回滚预案

- 仅需回滚 `scripts/studio-browser-smoke.mjs` 与本任务文档
- 如需清理验证数据，可后续手工删除本次 smoke 产生的 feedback / revision 数据

## 已知限制

- 仍然基于原生 DevTools Protocol 脚本，维护性不如专用测试框架
- 下载验证以页面 notice 为主，不验证本地下载文件内容
- 依赖本地运行栈健康和既有测试项目数据
