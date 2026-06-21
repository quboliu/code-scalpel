# 方案设计

## 候选方案

### 方案 A：只调 Tailwind class

- 优点：改动小。
- 缺点：`tack`、`tasks` 仍不会复用 `hf/` 组件，无法满足共享设计系统要求。

### 方案 B：页面内复用 `hf/` 组件，保留原业务组件和逻辑

- 优点：满足共享组件复用；功能风险可控；不碰全局与其它页面。
- 缺点：`tack/tasks` 的外层 layout header 不在本次目标文件内，页面内会形成概览级 header。

### 方案 C：同时改 route layout

- 优点：可以把 tabs 与 header 统一得更彻底。
- 缺点：超出用户列出的 5 个页面文件，风险和范围变大。

## 最终方案

采用方案 B：只编辑用户列出的 5 个页面文件，页面内部使用 HF 组件和视觉 token，业务 hook、store、handler、链接、表单字段全部保留。

## 实施切片

1. 认证页切片：
   - 替换琥珀渐变为白/浅灰亮底。
   - 卡片改为 `border-black/[0.08]`、紧凑 spacing、黑主按钮。
   - 保留所有字段、校验、错误、提交、语言切换、跨登录注册链接。

2. TACK 概览切片：
   - 引入 `PageHeader`、`AssetGrid`、`AssetCard`。
   - 6 个入口继续使用原 query 统计和原链接。
   - 保留图标和状态信息，但改为 HF 卡片元数据与 footer。

3. Tasks 概览切片：
   - 引入 `PageHeader`、`FilterRail`、`AssetGrid`、`AssetCard`、`EmptyState`、`CardSkeleton`、`Tag`。
   - 运行中任务 kind 筛选迁到左侧 facet rail；移动端保留折叠筛选。
   - KPI 和类型摘要用 HF 卡片展示；任务行继续用 `TaskRow` 保留打开/停止/实时流功能。
   - 保留错误、加载、刷新、卡住预警。

4. Assistant 切片：
   - 保留 `setForm('fullscreen')` 和 `loadConversations()`。
   - 页面返回一个亮底 HF fallback 面板，包含 `PageHeader` 和轻量 `EmptyState`，不接管 Cody 真实聊天。
   - 保证 overlay 仍是实际交互主体。

## 变更点

- 仅目标 5 个 page 文件和任务文档。
- 不修改 `hf/` 组件，不新增共享组件 API。
- 不修改 i18n 字典；新增少量页面内文案用 `locale === 'zh'` 分支双语处理。

## 兼容性

- 业务数据请求函数、store action、hook 参数、query key、路由链接全部沿用。
- 现有 layout tabs/sub-nav 不修改，所有子路由入口保留。
- `assistant` 不改变 Cody store 形态机，只增加背后 fallback UI。

## 回滚

- 回滚 5 个目标 page 文件即可恢复原视觉；不涉及数据迁移或 API 变更。

## 验证方案

- 执行静态差异审阅，确认功能代码路径未删除。
- 用 `git diff --check` 检查空白和补丁格式。
- 不运行 Docker、构建、安装依赖；按用户要求由 reviewer 负责 typecheck/build/deploy/screenshot。
