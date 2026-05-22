# 03 方案设计：Article Markdown 预览迁移 Things 主题

## 文档信息

- Task ID: 202605220348-article-markdown-things-theme
- 需求标题: Article Markdown 预览增强与 Things 主题默认化
- 日期: 2026-05-22
- 负责人: Codex

## 1. 设计目标

- 在所有前端 Markdown 渲染场景默认启用 Things 主题。
- 保持上游主题声明和 MIT 许可证。
- 不污染全站，不削弱现有图表 fenced block 渲染能力。
- 通过 AST 转换增强 Markdown，不开启任意 raw HTML。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 原样全局导入 `theme.css` | 最接近上游文件 | 会污染全站 `body/img/strong/em`，且 Obsidian 变量缺失 | 否 |
| B | 手工重写一套 Things-like CSS | 可控、体积小 | 不是完整迁移，容易偏离上游 | 否 |
| C | 机械转换上游 `theme.css` 为作用域 CSS，并添加兼容层 | 尽量保留上游声明，同时限制影响范围 | 需要补齐 React Markdown 与 Obsidian DOM 差异 | 是 |

## 3. 最终方案

### 3.1 方案说明

采用方案 C：

1. 从上游 `theme.css` 生成 `obsidian-things-scoped.css`。
2. 将选择器统一限制在 `.things-markdown` 子树内。
3. 在同一 CSS 文件中补齐必要 Obsidian 变量和 React Markdown DOM 兼容样式。
4. `MarkdownView` 新增 `theme` 参数，默认值为 `things`；只有明确传入 `theme="default"` 才使用旧渲染。
5. 为 `ReactMarkdown` 增加本地 remark 插件：
   - 扩展任务状态: 识别 `[/]`、`[-]`、`[>]` 等任务项，输出 `data-task`。
   - Obsidian 高亮: `==text==` 输出为安全的 `mark` HAST。
   - Wiki Link: `[[target]]` / `[[target|label]]` 输出为链接。
   - Tag: 行内 `#tag` 输出为标签链接样式。
6. 保留 `Pre` 拦截图表 fenced block 的现有能力。
7. 将直接使用 `ReactMarkdown` 的前端场景迁移到 `MarkdownView`，让所有 Markdown 输出共用同一默认主题。

### 3.2 选择理由

- 上游主题 MIT 许可允许复用，保留主题源声明更符合用户“一丝不变”的诉求。
- 作用域化能避免全站污染，符合现有产品模块隔离方式。
- AST 转换不需要打开 raw HTML，安全边界比 `rehype-raw` 更稳。

## 4. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码 | `MarkdownView.tsx` | 新增默认 Things 主题模式与 Obsidian Markdown remark 插件 |
| 代码 | 直接 `ReactMarkdown` 调用点 | 统一迁移到 `MarkdownView` |
| 样式 | `obsidian-things-scoped.css` | 上游 Things 主题作用域版本与兼容层 |
| 样式 | `globals.css` | 引入 Article Markdown 主题 CSS |
| 页面 | `doc-collections/[documentId]/page.tsx` | 阅读模式默认使用 Things 主题 |
| 文档 | `docs/change/...` | 记录分析、设计、验证、交付与命令 |
| 许可证 | `obsidian-things-LICENSE.txt` | 保存上游 MIT 许可证 |

## 5. 接口 / 数据结构 / 配置变更

### 5.1 接口变更

- 无。

### 5.2 数据结构变更

- 无。

### 5.3 配置变更

- 无部署配置变更。
- 前端全局 CSS 入口新增一个主题 CSS import。

## 6. 兼容性影响

- 向后兼容: Markdown 原文不变，仅改变阅读渲染。
- 前端兼容: `MarkdownView` 默认使用 Things；旧渲染可通过 `theme="default"` 保留。
- 数据兼容: 不迁移、不写入新字段。
- 部署兼容: 只需重新构建 frontend。

## 7. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| 作用域转换遗漏 | 某些 Things 样式不生效 | 浏览器截图检查标题、引用、任务、代码、表格、标签 | Markdown 容器 DOM 与视觉 |
| AST 插件破坏普通文本 | Markdown 内容被误转换 | 限定语法边界并保留无法识别文本 | 构建和页面冒烟 |
| CSS 与图表组件冲突 | Mermaid/Graphviz 图表显示异常 | 图表 wrapper 保留现有结构，主题只处理容器视觉 | 图表 fenced block 冒烟 |

## 8. 回滚方案

### 8.1 回滚条件

- 目标 Article 页面无法正常渲染。
- Things 主题样式污染其他核心页面。
- 构建失败或部署后 frontend 异常。

### 8.2 回滚步骤

1. 回滚本任务 commit。
2. 重新执行 frontend 构建。
3. 使用 `docker compose -f deployments/docker-compose.yml up -d --no-deps frontend` 更新 3000。

### 8.3 回滚影响

- Markdown 渲染场景恢复原 Tailwind typography 或手写 Tailwind 风格。
- 不影响后端数据。

## 9. 验证方案

### 9.1 构建验证

- 在 `web/app` 执行 `npm run build`。

### 9.2 测试验证

- 运行前端相关测试或最小可行构建检查。

### 9.3 冒烟验证

- 启动本地前端，访问 `/doc-collections/:documentId` 和至少一个非 Article Markdown 场景。
- 验证 Markdown 阅读/消息/报告默认 Things 主题。
- 使用测试 Markdown 验证表格、代码、引用、图片、标签、wiki link、高亮和扩展任务状态。

### 9.4 监控观察点

- 浏览器 Console 是否有 React/Markdown 错误。
- Network 是否成功加载页面资源。
- 3000 frontend 容器是否健康运行。

## 10. 设计结论

- 是否可实施: 是。
- 实施边界: 前端 Markdown 渲染场景、主题 CSS、Markdown 渲染增强。
- 需补充事项: 部署后需用浏览器对用户给出的目标 URL 做症状级验证。
