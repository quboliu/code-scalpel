# 01 需求分析

## 文档信息

- Task ID: 202606040253-browse-references-ui-upgrade
- 需求标题: Browse references 第一阶段界面升级
- 日期: 2026-06-04
- 负责人: Codex
- 任务级别: A

## 背景

用户反馈 Composer 的 Browse references（附件浏览/浏览引用）选择界面过于简陋，视觉上接近纯白弹窗加黑色线条。上一任务 `202606040244-browse-references-ui-design` 已使用本机 AGY CLI 产出设计方向。实施中先落地三栏结构、资源类型侧栏、资源列表、右侧分类型预览和明确状态设计；用户后续明确拒绝深色方案，要求改回浅色，因此最终视觉采用浅色专业工具台。

## 目标

1. 将 Browse references 从基础白色黑线弹窗升级为更精致的浅色开发者工具界面。
2. 保留现有候选资源查询、选择、插入和图集源码渲染逻辑。
3. 落地第一阶段设计，不引入高风险的额外查询、复杂快捷键或全新依赖。
4. 完成组件测试、构建、重新部署和真实浏览器症状级验证。

## 非目标

1. 不重写 `@` 候选资源后端接口。
2. 不实现全类型资源数量预取，避免新增并发请求和可见性判断风险。
3. 不实现第二阶段的收藏、最近使用、完整键盘导航、Monaco 预览或 Diagram 交互缩放。
4. 不改数据库、鉴权、生产配置或部署脚本。

## 用户故事

作为使用 Composer 的用户，我点击 Browse references 后，希望看到一个层次清楚、外观专业的附件浏览界面，能快速切换资源类型、搜索资源、预览当前资源，并插入选中的引用。

## 输入输出

- 输入: `referenceKinds`、搜索关键词、当前 engine、候选 fetcher 返回的 `CandidateItem.meta`。
- 输出: 用户选择的 `ComposerReference`，通过现有 `onPick` 回调回传。

## 影响范围

- 前端组件: `web/app/src/components/composer/BrowseModal.tsx`
- 前端测试: `web/app/src/__tests__/components/composer-browse-modal.test.tsx`
- 任务文档: `agentic/tasks/202606040253-browse-references-ui-upgrade/`

## 约束

1. 必须遵守调试纪律：不能用构建通过替代真实症状验证。
2. 必须优先使用现有 React、Tailwind、lucide-react 和 `GraphRenderer`。
3. 不引入大面积紫蓝渐变、装饰性 orb、营销风 hero 或卡片嵌套卡片。
4. 保持文字不溢出，固定列表和预览区域尺寸，避免动态内容撑破弹窗。

## 风险

1. 大量 Tailwind 类名可能影响移动端布局，需要做响应式约束。
2. 右侧预览仍依赖内联 `meta` 字段，部分资源可能只有少量信息，需要清晰空态。
3. 浅色工具台需要避免退回“纯白加黑线”的简陋观感，需要通过层级、分栏、间距、图标和柔和边框体现设计质量。

## 验收

1. Browse references 弹窗呈现三栏或响应式两栏结构，视觉不再是纯白黑线。
2. 可切换资源类型、搜索、聚焦资源、插入资源。
3. Diagram set 对可渲染源码继续使用 `GraphRenderer`，不请求失效 thumbnail。
4. 组件测试通过，`npm run build` 通过。
5. 已重新部署 frontend，真实页面验证有截图、DOM 几何和 console error 结果。
