# 方案设计

## 候选方案

### 方案 A：接入 `prism-react-renderer`

与 UA 原生一致，用 `Highlight` 生成 token，再按当前 visible segments 映射到行渲染。

优点：最贴近 UA，维护成本低。

缺点：新增依赖和 bundle 体积。

### 方案 B：复用 CodeMirror 只读编辑器

用现有 CodeMirror 依赖实现只读源码查看。

优点：无需新增依赖。

缺点：和 UA 原生不一致，且会引入编辑器交互语义，容易影响 dock/modal 布局。

### 方案 C：手写关键词 tokenizer

只给常见语言做简单关键字着色。

优点：无依赖。

缺点：不可维护，不符合“对标 UA 原生”的目标。

## 最终方案

采用方案 A。

## 设计细节

- 添加 `prism-react-renderer@^2.4.1`。
- `CardsCodeViewer` 中用 `Highlight` 对完整 `content` 做 token 化。
- 根据 `segments`：
  - `fold` segment 保持折叠 marker。
  - `line` segment 取 `tokens[lineNumber - 1]` 渲染。
- 行级 UI 继续使用现有 `.codeLine` / `.codeLineHighlighted`。
- token 内容包在 `.codeLineContent` 容器中，保留 `white-space: pre`。
- `visibleCodeViewerText` 不变，复制继续来自 segments，不受 token DOM 影响。
- 语言取值继续使用后端 extension 或 fallback，并做 UA 风格 fallback。

## 兼容性

- 后端 API 不变。
- CodeViewer selection 类型不变。
- 无数据库、公共接口、部署配置变化。

## 回滚方案

回滚本任务 commit，并运行 `npm install` 或恢复 package-lock，即可回到纯文本 CodeViewer。

## 验证方案

- 运行 CodeViewer 工具函数测试。
- 运行 TypeScript 检查。
- 运行生产构建。
- 部署 frontend 到 3000。
- 真实浏览器打开源码，确认 CodeViewer 可见、token span 存在、console error 为 0。
