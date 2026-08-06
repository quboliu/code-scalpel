# 03 方案设计

## 候选方案

### 方案 A: 只换颜色和间距

优点是改动最小。缺点是无法解决信息架构简陋的问题，顶部 kind pills、左右五五分栏和预览弱层级仍保留。

### 方案 B: 第一阶段三栏工作台

保留现有数据流，把弹窗升级为 Header + 左侧 kind sidebar + 中间搜索列表 + 右侧预览 + 底部状态/动作。优点是符合 AGY 的信息架构方向，能显著改善体感，风险可控。实施中根据用户反馈调整为浅色视觉，不采用深色工作台。

### 方案 C: 第二阶段完整交互重构

加入全类型 count 预取、收藏、最近使用、键盘导航、Monaco、SVG pan/zoom。优点是功能完整，缺点是涉及更多查询和状态机，当前风险过高。

## 最终方案

采用方案 B。第一阶段只重塑布局和浅色视觉，不改变候选 fetcher、插入回调、资源类型配置和图集渲染判定。

## 实施切片

1. 文档切片：创建任务文档并记录命令。
2. UI 切片：将 modal 改为浅色三栏工具台，避免深色方案和纯白黑线方案。
3. 状态切片：升级加载、空态、预览空态、无预览状态。
4. 预览切片：按资源 kind 展示 badge、meta、描述、count、源码/markdown，保留 Diagram set `GraphRenderer`。
5. 验证切片：更新组件测试，执行前端测试、构建、部署和真实浏览器验证。

## 变更点

- `BrowseModal.tsx`
  - 增加 `Search`、`FileText`、`Image`、`Code2`、`BookOpen`、`PenTool`、`GitBranch`、`Sparkles`、`CheckCircle2`、`ArrowRight`、`Layers3` 等 lucide 图标。
  - 引入 `cn` 简化条件 class。
  - 将顶部 kind pills 改为左侧垂直导航。
  - 将列表和预览改成明确的中/右栏。
  - 优化加载、空态、当前选中态和插入操作区。
- `composer-browse-modal.test.tsx`
  - 保留图集预览防回归测试。
  - 增加资源类型切换和插入行为的基本测试。

## 接口和数据结构

不改变公开 props、TypeScript 类型、HTTP API 或后端 DTO。

## 兼容性

1. 单资源类型时仍显示侧栏，只是只有一个 kind 项。
2. 没有图标的 kind 使用本地 fallback icon。
3. 没有 meta 的资源仍可显示名称、kind 和插入按钮。
4. 小屏幕下 modal 改为上下/两栏响应式，避免横向溢出。

## 回滚方案

如上线后视觉或交互出现明显问题，可回滚本任务提交，恢复上一版 BrowseModal。因不涉及接口和数据结构，回滚不需要数据库或后端配合。

## 验证方案

1. `npm test -- composer-browse-modal.test.tsx`
2. `npm run build`
3. Docker 重新构建并部署 frontend。
4. 用 frontend-verify/puppeteer 打真实 `http://192.168.67.3:3000`，打开 Composer Browse references，截图、量弹窗几何和检查 console error。
