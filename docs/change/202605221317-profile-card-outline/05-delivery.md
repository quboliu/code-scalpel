# 交付总结与闭环

## 文档信息

- Task ID: 202605221317-profile-card-outline
- 日期: 2026-05-22
- 闭环状态: 已闭环

## 改了什么

- 在项目详情页 Profile Card 区块增加可折叠大纲栏。
- 大纲从 Profile Card markdown 的 ATX heading 自动提取。
- 正文 heading 通过 `MarkdownView` 可选参数生成稳定 id，默认不影响其它 markdown 场景。
- 大纲点击使用局部滚动容器编程式滚动，不依赖窗口 hash 跳转。
- 正文滚动时高亮当前章节；移动端点击大纲项后自动收起。
- 新增 helper 单元测试和 `MarkdownView` DOM id 一致性测试。

## 为什么这么改

- Profile Card 是长文档，缺少大纲会导致阅读和跳转成本高。
- 把 heading anchor 做成 `MarkdownView` 的可选能力，可以保证 Profile Card 可跳转，同时保持其它页面兼容。
- 大纲解析与正文 heading id 共享同一套 slug 和去重逻辑，降低重复标题、格式化标题导致的跳转失效风险。

## 改动文件

- `web/app/src/app/(dashboard)/codesets/[id]/page.tsx`
- `web/app/src/components/doc-collection/MarkdownView.tsx`
- `web/app/src/components/doc-collection/markdown-headings.ts`
- `web/app/src/__tests__/components/markdown-headings.test.ts`
- `web/app/src/__tests__/components/markdown-view-heading-anchors.test.tsx`
- `docs/change/202605221317-profile-card-outline/*`

## 配置、接口、数据变更

- 无后端接口变更。
- 无数据库变更。
- 无配置项变更。
- 部署时重建并重启了 Docker Compose 的 frontend；Compose 同时重建并重启了 server 依赖服务。

## 验收结论

| 验收项 | 状态 |
| --- | --- |
| Profile Card 有内容时左侧出现大纲 | 已完成 |
| 大纲可收起和展开 | 已完成 |
| 点击大纲项可滚动到对应章节 | 已完成 |
| 移动端不遮挡阅读，点击后自动收起 | 已完成 |
| 不影响其它 MarkdownView 默认调用 | 已完成，默认 `headingAnchors=false` |
| agy 设计和代码评审 | 已完成并采纳合理意见 |
| 当前代理 subagent 评审 | 已完成并采纳合理意见 |
| 构建、测试、浏览器症状级验证 | 已完成 |

## 验证证据

- `npm test -- markdown-headings.test.ts markdown-view-heading-anchors.test.tsx`：2 个测试文件、6 项测试通过。
- `npm run build`：通过。
- `docker compose -f deployments/docker-compose.yml up -d --build frontend`：部署成功。
- Headless Chromium 验证目标页面：
  - 大纲 14 项。
  - 点击 `重要包` 后正文局部滚动 `scrollTop=2251`。
  - 桌面端收起后展开按钮存在。
  - 390px 移动端点击后自动收起。
  - 未出现 mermaid 语法错误。

## 遗留问题

- Setext heading 暂未纳入大纲解析。当前 Profile Card 生成器目标格式为 ATX heading，此项不阻断发布。
- 工作区存在与本任务无关的未跟踪目录 `docs/change/202605221327-space-module-redesign/`，提交时不得混入。

## 上线建议

本任务已完成代码、评审、部署和症状级验证，可发布。
