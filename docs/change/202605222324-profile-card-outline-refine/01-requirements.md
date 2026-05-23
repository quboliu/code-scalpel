# 需求分析

## 文档信息

- Task ID: `202605222324-profile-card-outline-refine`
- 日期: 2026-05-22
- 任务级别: A 级

## 需求背景

用户反馈上一轮 Profile Card 整体重设计后效果更差，要求回退到修改之前的实现。回退后，只针对 Profile Card 的 Outline 样式做小范围优化，重点解决当前 Outline 定位高亮不够简洁优雅，尤其左侧黄色小边框较丑的问题。

## 目标

1. 回退上一轮 Profile Card 整体重设计提交。
2. 保留修改前的 Profile Card 页面结构、正文排版、按钮和空态。
3. 仅优化旧版 Profile Card Outline 的 active heading 视觉。
4. 去掉 active 项左侧黄色边框。
5. 保留大纲可收起、点击滚动、滚动定位高亮等行为。
6. 部署到 Docker 3000 并在目标页面做症状级截图验证。

## 非目标

1. 不重新设计 Profile Card 整体阅读器。
2. 不修改 Profile Card 生成链路、后端接口和数据库。
3. 不修改 Markdown 文档内容。
4. 不引入新的 UI 组件或依赖。

## 输入输出

- 输入：当前项目详情页 Profile Card Markdown 与标题列表。
- 输出：回退后的 Profile Card UI，以及更简洁的 Outline active 样式。

## 影响范围

- `web/app/src/app/(dashboard)/codesets/[id]/page.tsx`
- 上一轮新增的 Profile Card 阅读器组件、测试、CSS 和变更文档会随回退移除。
- 本任务文档位于 `docs/change/202605222324-profile-card-outline-refine/`。

## 约束条件

1. 必须先分析、设计，再实施。
2. 本次改动必须克制，不能再次扩大到整体视觉重做。
3. 不使用黄色左边框作为 active 状态。
4. Outline 样式必须和现有后台工具风格一致，保持简洁、稳定、可读。

## 风险点

1. 回退提交可能删除上一轮新增文件，需要确认仅影响上一轮变更。
2. Outline active 样式过弱可能导致当前定位不明显。
3. 修改大纲 item class 时可能影响移动端大纲点击与滚动体验。

## 验收标准

1. 上一轮 Profile Card 整体重设计已回退。
2. Outline active 项不再出现黄色左边框。
3. active 项仍能被清楚识别，整体比原黄色边框更简洁。
4. 点击大纲、滚动定位和收起按钮可用。
5. 前端构建通过。
6. Docker 3000 部署后，目标页面截图验证通过。
