# 交付总结与闭环

## 文档信息

- Task ID: 202605211223-homepage-hero-copy
- 日期: 2026-05-21
- 闭环状态: 已完成

## 任务目标

重写首页首屏主标题和说明文案，让表达更准确、更有产品辨识度。

## 变更说明

- 英文主标题从 “A clean command center for code knowledge graphs.” 改为 “See how a codebase really works.”
- 英文说明从抽象的 “source of truth / semantic graphs” 表达，改为明确说明 Code Scalpel 会映射 packages、files、functions、call paths，并帮助团队追踪影响、解释架构、形成可行动知识。
- 中文文案同步改为“看清一个代码库真正如何运转。”及对应说明。

## 改动文件

- `web/app/src/lib/i18n.tsx`

## 验证结果

- `npm run build` 通过。
- 已重启 3002 预览服务，地址为 `http://192.168.67.3:3002`。

## 是否达标

已达标。原文已移除，新文案更直接表达产品价值，没有改变首页布局、Logo 或路由。

## 已知限制

本次只更新当前分支源码和 3002 预览服务。若要让 3000 展示新文案，需要重启或重新部署 3000 前端服务。
