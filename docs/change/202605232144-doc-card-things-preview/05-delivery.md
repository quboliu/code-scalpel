# 05 交付总结与闭环

## 文档信息

- Task ID: 202605232144-doc-card-things-preview
- 需求标题: 文档集合文章卡片 Things 主题预览美化
- 日期: 2026-05-23
- 负责人: Codex

---

## 第一部分：变更说明

### 1. 改了什么

- `/doc-collections` 文章卡片预览从纯文本摘要改为 Things 主题 Markdown 缩略预览。
- `MarkdownView` 增加 `preview` 模式，列表预览不触发 Mermaid、Graphviz、D2、PlantUML、Markmap 等重型图表渲染。
- 卡片点击结构改为文章打开区域和删除按钮同级，避免嵌套链接和键盘事件冒泡问题。
- 增加卡片预览专用 Things CSS，提供白底纸张、缩放、裁切和渐隐效果。
- 增加可复跑浏览器验证脚本，并保存桌面、移动截图。

### 2. 为什么这么改

用户要求“直接使用 Things 主题渲染之后的样子”。复用 `MarkdownView theme="things"` 可以与详情页阅读态保持一致；通过预览模式、按块截取和局部 CSS，控制列表页性能、尺寸和交互风险。

### 3. 改动文件清单

| 文件 | 改动类型 | 说明 |
| --- | --- | --- |
| `web/app/src/app/(dashboard)/doc-collections/page.tsx` | 修改 | 卡片预览改为 Things Markdown；新增按块截取；重构卡片打开和删除按钮交互 |
| `web/app/src/components/doc-collection/MarkdownView.tsx` | 修改 | 新增 `preview` 参数，预览模式禁用图表组件渲染 |
| `web/app/src/styles/obsidian-things-scoped.css` | 修改 | 新增 `.things-markdown.doc-card-preview` 专用样式 |
| `docs/change/202605232144-doc-card-things-preview/` | 新增 | 需求、现状、方案、验证、交付、命令记录和截图证据 |

### 4. 配置 / 接口 / 数据变更

#### 4.1 配置变更

- 是否有: 无。
- 详情: 未修改运行配置。

#### 4.2 接口变更

- 是否有: 无。
- 详情: 仍使用现有文档集合接口。

#### 4.3 数据变更

- 是否有: 无。
- 详情: 未修改数据库结构或业务数据。

### 5. 风险与回滚

#### 5.1 是否需要回滚预案

- 需要轻量回滚预案。

#### 5.2 回滚方式

- 回退 `doc-collections/page.tsx` 中卡片预览实现，恢复纯文本摘要。
- 移除 `MarkdownView` 的 `preview` 参数及 `.doc-card-preview` 样式。
- 重新执行 `npm run build` 和浏览器冒烟验证。

### 6. 已知限制

- `previewMarkdown()` 目前用 `line.includes('|')` 识别表格块，后续可收窄为更严格的 GFM 表格判断。
- 卡片打开区域使用 `div role="link"`，已通过键盘验证；后续如需进一步提升原生语义，可改为非嵌套真实链接或覆盖层方案。

---

## 第二部分：闭环验收

### 7. 需求完成情况

| 需求项 | 是否完成 | 说明 |
| --- | --- | --- |
| 文章卡片预览更美观 | 完成 | 卡片上方已呈现 Things 纸张缩略图效果 |
| 使用 Things 主题渲染后的样子 | 完成 | 直接复用 `MarkdownView theme="things"` |
| 先和 agy 讨论方案 | 完成 | agy 实施前评审已完成并反馈补强点 |
| 实施后让 agy 评阅 | 完成 | agy 最终同意交付 |

### 8. 验收项逐条核对

| 验收项 | 是否满足 | 证据 |
| --- | --- | --- |
| AC-1 卡片预览使用 Things 主题渲染 | 满足 | `previewCount=10`，截图显示 Things 标题和下划线样式 |
| AC-2 视觉接近参考截图 | 满足 | 桌面/移动截图已保存 |
| AC-3 布局稳定 | 满足 | 桌面/移动截图无重叠；Console 空 |
| AC-4 现有功能不回归 | 满足 | 卡片点击跳转；删除按钮 Enter/Space 停留列表并弹确认 |
| AC-5 验证闭环 | 满足 | 构建、测试、浏览器验证和 agy 评阅均完成 |

### 9. 验证证据汇总

- `npm run build`: 通过。
- `npm test -- markdown`: 通过，4 个测试文件、16 个测试。
- `verification-result.json`: 桌面/移动均通过，Console 空。
- 截图:
  - `screenshots/doc-card-preview-desktop-3002.png`
  - `screenshots/doc-card-preview-mobile-3002.png`

### 10. 遗留问题

| 问题 | 影响 | 是否阻塞上线 | 后续建议 |
| --- | --- | --- | --- |
| 表格块识别可更严格 | 普通段落含 `|` 时可能被当成表格块 | 否 | 后续改为 GFM 表格结构判断 |
| 卡片打开区域非原生 `<a>` | 语义可继续优化 | 否 | 后续可改为非嵌套真实链接或覆盖层 |

### 11. 上线建议 / 是否可发布

- 是否建议发布: 是。
- 发布条件: 按正常前端构建发布流程执行。
- 灰度建议: 常规发布即可。
- 监控观察点: `/doc-collections` 首屏加载、Console 错误、卡片点击和删除按钮行为。

### 12. 后续待办

- 可选优化 `previewMarkdown()` 的 GFM 表格识别。
- 可选补充 Tab 顺序自动化验证。

### 13. 最终结论

- 本次任务是否闭环: 是。
- 如未闭环，阻塞点: 无。
