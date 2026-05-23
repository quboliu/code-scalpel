# 方案设计

## 文档信息

- Task ID: `202605222256-profile-card-visual-redesign`
- 日期: 2026-05-22

## 设计原则

1. 把 Profile Card 作为“技术画像报告阅读器”，不是普通 Markdown 卡片。
2. 保持后台工具风格：清晰、克制、可扫描、便于长时间阅读。
3. 用稳定布局解决长文档阅读问题：标题区、元信息区、大纲区、正文区各自职责明确。
4. 不改共享 MarkdownView 的全局样式，只在 Profile Card 外层做局部增强。

## 候选方案对比

| 方案 | 内容 | 优点 | 缺点 | 结论 |
| --- | --- | --- | --- | --- |
| A. 只调 `prose` 样式 | 改字体、行距和边距 | 改动小 | 无法解决整体丑和导航弱的问题 | 不采用 |
| B. 独立报告阅读器 | 重写 ProfileCardReader 的外壳、标题、元信息、大纲和正文排版 | 针对问题完整；不影响其它 Markdown 场景 | 改动集中但略多 | 采用 |
| C. 全局改 MarkdownView Things 主题 | 所有 Markdown 统一变漂亮 | 影响面大 | 会波及 QA、Agent、文档集合等页面 | 不采用 |

## 最终方案

采用方案 B：在项目详情页内重构 Profile Card 的局部阅读器。

### 结构设计

```text
Profile Card Section
  Header row: title + status badges + actions
  Reader shell
    Report header band
      title
      meta chips: sections / words / language / updated status
    Body grid
      Outline rail
      Article surface
```

### 视觉设计

1. 外层使用单一 `rounded-lg border bg-card` 阅读器边框，不再让正文像普通空白卡片。
2. 报告顶部使用细边框和低饱和背景块，展示“Profile Card / Project Intelligence”类信息，但不做 hero。
3. 大纲栏用浅色导航 rail，active 项使用左侧强调线和轻背景，折叠后保留图标按钮。
4. 正文区域使用接近报告纸面的 `bg-background`，限制最大行宽，提升行距和表格/代码块留白。
5. 颜色使用中性底色 + 少量 emerald / sky / amber 作为状态和元信息点缀，避免单一色系。

### 交互设计

1. 大纲可收起，桌面端收起后保留窄 rail。
2. 点击大纲平滑滚动到对应标题。
3. 移动端点击大纲后自动收起，避免占据阅读空间。
4. Active heading 继续由滚动容器计算。
5. 缺失状态仍展示状态 badge、错误信息、生成按钮和 Tasks 链接。

## 变更点清单

- `web/app/src/app/(dashboard)/codesets/[id]/page.tsx`
  - 调整 Profile Card section header 和 action 区样式。
  - 调整缺失/生成中状态空态。
- `web/app/src/app/(dashboard)/codesets/[id]/profile-card-reader.tsx`
  - 新增独立 Profile Card 阅读器。
  - 增加章节数、字数/词数、阅读时间等文档统计 helper。
  - 保留大纲提取、active heading、平滑滚动和收起行为。
- `web/app/src/app/globals.css`
  - 增加 `.profile-card-prose` 局部样式，增强正文标题、表格和长文本换行。
- `web/app/src/__tests__/...`
  - 补充文档统计 helper 测试。
- `docs/change/202605222256-profile-card-visual-redesign/*`
  - 记录需求、现状、设计、验证和闭环。

## 接口、数据结构与配置变更

- 不修改 API。
- 不修改数据库。
- 不新增环境变量。
- 不新增依赖。

## 兼容性影响

- 只影响项目详情页 Profile Card 区域。
- Space 页面、Tasks 页面、Profile Card 生成链路不受影响。
- MarkdownView 共享组件不改默认输出，避免横向视觉回归。

## 回滚方案

1. 回滚本次 commit。
2. 重新构建部署 frontend。
3. 后端和数据库无需回滚。

## 验证方案

1. 执行前端相关测试。
2. 执行 `npm run build`。
3. 重建部署 Docker frontend。
4. 访问目标页面，验证 Profile Card 视觉、正文、大纲、按钮和状态展示。
5. 如环境可用，使用浏览器自动化截图检查桌面和移动视口。
