# 02 现状分析

## 当前实现位置

Browse references 由 `web/app/src/components/composer/BrowseModal.tsx` 实现，在 `Composer.tsx` 中作为 `@` 引用的“浏览全部”弹窗使用。

## 当前关键路径

1. `open` 为真时显示固定居中的 modal。
2. `referenceKinds[0]` 作为默认 active kind。
3. `useCandidates(activeConfig, query, { engine, pageSize: 30 })` 只查询当前 active kind。
4. 列表点击后设置 `focusKey`。
5. 右侧 `Preview` 根据 `CandidateItem.meta` 渲染图、文本、描述和插入按钮。
6. 双击列表行或点击插入按钮调用 `onPick`，然后关闭弹窗。

## 已知问题

1. 当前视觉以 `bg-background`、`border-border` 和基础 flex 布局为主，界面显得简陋。
2. kind 切换是顶部 pill，资源列表和预览各占一半，缺少清晰信息架构。
3. 空态、加载态、当前资源元信息和资源类型标识的层级较弱。
4. 弹窗 `max-w-3xl` 对多类型资源浏览偏窄，不利于右侧预览。

## 已修复依赖问题

上一任务 `202606040225-composer-diagram-preview-bugfix` 已修复图集预览破图：可渲染 Diagram set 使用 `GraphRenderer`，不再优先请求可能失效的 thumbnail。

## 可复用能力

1. `lucide-react` 已是依赖，可用于搜索、关闭、插入、资源类型和状态图标。
2. `GraphRenderer` 已可渲染 mermaid、graphviz、d2、plantuml。
3. `cn` 工具可合并 Tailwind 类名。
4. 现有测试已验证 Diagram set 不渲染 stale thumbnail。

## 上下游影响

本次仅改 BrowseModal 展示层，保持 props、`ReferenceKindConfig`、`ComposerReference` 和 `useCandidates` 约定不变。理论上不会影响后端接口、资源可见性接口或 Composer tray 数据结构。
