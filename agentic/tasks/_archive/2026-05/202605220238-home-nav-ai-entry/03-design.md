# 方案设计

## 候选方案对比

### 方案一：只给 `/codesets` 单页单独覆盖样式

- 优点：改动较小。
- 缺点：只有 `/codesets` 对齐，其他 dashboard 页面仍不一致，且容易产生重复样式。

### 方案二：调整 `TopNavbar` 外层布局，让 dashboard 顶栏与主页使用相同容器宽度

- 优点：统一所有 dashboard 页面的品牌区位置，和主页 header 的 max-width 与 padding 规则一致。
- 缺点：需要检查导航项在宽屏与窄屏下的排列。

### 方案三：抽取共享 Header 组件

- 优点：长期复用最好。
- 缺点：本次需求较窄，抽象会扩大改动范围。

## 最终方案与选择理由

采用方案二，并在主页复用现有 `AdvisorIcon` 与 `AdvisorWidget`。这样既能精准修复用户看到的不一致，又不会引入大范围重构。

## 变更点清单

- `TopNavbar`：将 header 内部内容包入与主页一致的 `mx-auto flex h-16 max-w-7xl ... px-4 sm:px-6 lg:px-8` 容器。
- `TopNavbar`：保留现有 logo、AI 助手、导航项、语言与用户菜单，但去掉导致品牌区偏移的独立左侧 padding。
- `HomePage`：引入 `AdvisorIcon`、`AdvisorWidget` 和 `useAdvisorStore`，在主页设置 widget 模式并挂载浮窗。
- `HomePage`：把 AI 助手图标加入主页 header 的右侧操作区。

## 接口、数据结构、配置变更

- 接口：无变更。
- 数据结构：无变更。
- 配置：无变更。

## 兼容性影响

- Dashboard 顶栏位置会更接近主页，在宽屏上品牌区不再贴近页面左边缘。
- AI 助手主页入口复用现有 store，不改变 `/assistant` 全屏页。

## 回滚方案

- 回滚 `TopNavbar` 的外层容器调整。
- 移除主页新增的 `AdvisorIcon`、`AdvisorWidget` 与 widget mode 初始化。

## 验证方案

- 执行前端构建检查。
- 启动前端服务或复用现有服务，通过浏览器检查 `/` 与 `/codesets` 顶部品牌区位置。
- 点击主页 AI 助手图标，确认浮窗出现。
