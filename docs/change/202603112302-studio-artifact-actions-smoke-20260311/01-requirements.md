# 需求分析：202603112302-studio-artifact-actions-smoke-20260311

## 需求背景

仓库内已经存在可重复执行的 Studio 浏览器 smoke 脚本 `npm --prefix web/app run smoke:studio`，并已覆盖：

- 未登录访问 Studio 深链接时跳转登录页
- 已登录访问 Studio 主路径
- run 详情页可达
- artifact 详情页可达

但最近的 Studio 信息架构重构闭环文档明确指出，artifact 详情页中的关键动作仍未纳入 smoke：

- 提交反馈
- 创建修订
- 下载产物
- 下载报告

这导致知识生成主链路虽然“可用”，但产物交付后的关键交互缺少自动化回归保护。

## 目标

- 扩展现有 Studio 浏览器 smoke
- 覆盖 artifact 详情页中的 feedback submit、revision submit、artifact download、report download
- 输出可复用的结果摘要与 HTML/JSON 证据
- 尽量不修改业务代码，仅增强回归验证能力

## 非目标

- 不新增 Studio 业务功能
- 不重构前端页面结构
- 不新增新的测试框架
- 不扩展成全站 E2E 回归套件

## 输入输出

### 输入

- 现有 `scripts/studio-browser-smoke.mjs`
- 现有 artifact 详情页实现
- 当前本地运行环境中的 Studio 验证数据

### 输出

- 扩展后的 smoke 脚本
- 实际执行后的验证记录
- 本次任务完整闭环文档

## 影响范围

- `scripts/studio-browser-smoke.mjs`
- `docs/change/202603112302-studio-artifact-actions-smoke-20260311/`
- 如有必要，少量文档或脚本辅助内容

## 约束条件

- 必须优先复用现有 smoke 脚本，不额外引入 Playwright/Cypress 等新框架
- 应避免修改前端业务代码，除非现有 DOM 无法稳定驱动
- 验证必须基于真实浏览器运行，而不是仅理论推断
- 文档必须使用中文

## 风险点

- smoke 依赖本地已有可访问的 Studio 数据
- 创建反馈/修订会改变测试数据，脚本必须能容忍历史数据累积
- 下载动作在 headless Chromium 下未必直接暴露文件系统结果，需要采用可靠替代证据
- 如果页面文案或结构调整过于频繁，脚本可能变脆

## 验收标准

- 一个固定命令仍可执行 smoke：`npm --prefix web/app run smoke:studio`
- artifact 详情关键动作都被实际触发并有成功判定
- 结果摘要中能明确看见每个动作的通过状态
- 生成对应 HTML/JSON 证据文件
