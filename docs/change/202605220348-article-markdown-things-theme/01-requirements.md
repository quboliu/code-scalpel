# 01 需求分析：Article Markdown 预览迁移 Things 主题

## 文档信息

- Task ID: 202605220348-article-markdown-things-theme
- 需求标题: Article Markdown 预览增强与 Things 主题默认化
- 日期: 2026-05-22
- 负责人: Codex
- 关联需求/工单: 用户对话需求

## 1. 需求背景

用户希望将 Obsidian 社区主题 `colineckert/obsidian-things` 的视觉风格迁移到本系统 Article 模块的 Markdown 预览页，并将其设置为默认 Markdown 主题。目标页面为 `/doc-collections/:documentId`，当前样例地址为 `http://192.168.67.3:3000/doc-collections/822d744c-6cc8-4d11-860d-157c7d1ab22f`。

补充需求：所有 Markdown 场景都默认使用 Things 主题，不仅限于 Article 页面。

上游主题仓库 `https://github.com/colineckert/obsidian-things` 当前 manifest 版本为 `2.2.3`，许可证为 MIT。可在保留版权与许可证说明的前提下复用主题代码。

## 2. 目标与非目标

### 2.1 目标

- 全站所有前端 Markdown 渲染场景默认使用 Things 主题风格。
- 保留并适配 Things 主题在 Markdown 阅读中可见的核心样式：标题、引用、粗体、斜体、代码、代码块、表格、图片、标签、任务列表、进度条等。
- 增强 Markdown 功能，使预览更接近 Obsidian 阅读体验，至少支持 GFM、Obsidian 高亮、内部链接、标签与扩展任务状态。
- 主题样式只作用于 Markdown 渲染容器，不污染全站 UI、导航、编辑器和非 Markdown 模块。
- 交付可构建、可部署、可在浏览器中完成症状级验证。

### 2.2 非目标

- 不重写 Markdown 编辑器。
- 不实现完整 Obsidian 插件生态。
- 不改后端 document API、数据库结构或权限逻辑。
- 不把 Things 主题设置为整个站点 UI 的全局主题。

## 3. 输入与输出

### 3.1 输入

- 用户输入: 上游主题仓库 URL、目标页面 URL、默认主题要求。
- 系统输入: 现有 `MarkdownView`、Article 详情页、前端依赖与 Tailwind 配置。
- 依赖输入: `obsidian-things` 的 `theme.css`、`manifest.json`、`LICENSE`。

### 3.2 输出

- 页面输出: `/doc-collections/:documentId`、Agent 报告、Advisor 回复、QA 回复、图谱解释等 Markdown 场景展示 Things 风格 Markdown。
- 代码输出: 主题 CSS、Markdown 渲染增强插件、页面样式接入。
- 文档输出: 本任务的需求、现状、设计、验证、交付和命令记录。

## 4. 影响范围

### 4.1 涉及模块

- `web/app/src/components/doc-collection/MarkdownView.tsx`
- 所有直接使用 `ReactMarkdown` 的前端页面与组件
- `web/app/src/app/(dashboard)/doc-collections/[documentId]/page.tsx`
- Markdown 预览相关样式文件

### 4.2 涉及接口

- 无后端接口变更。

### 4.3 涉及配置

- 可能新增前端样式导入；不修改部署脚本。

### 4.4 涉及数据/存储

- 不修改现有文档数据结构。

### 4.5 涉及部署/运维

- 前端需要重新构建并更新 3000 端口运行的 frontend 容器。

## 5. 约束条件

- 必须保留上游 MIT 许可证与来源说明。
- 上游 CSS 是 Obsidian 应用主题，不能无作用域地直接导入全站。
- React Markdown 的 DOM 与 Obsidian 的 DOM 不完全一致，需要兼容层。
- 不得引入未评估的 raw HTML 渲染，避免扩大 XSS 风险。

## 6. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| 原主题依赖 Obsidian 专用 DOM/变量 | 直接导入后样式不完整或污染全站 | 高 | 将 CSS 作用域限制在 Markdown 容器，并补齐必要变量和 DOM 类名 |
| Markdown 功能增强引入 raw HTML | 可能产生 XSS 风险 | 中 | 优先使用 AST 转换，不开启任意 HTML 解析 |
| Tailwind typography 与主题冲突 | 主题视觉被 `prose` 覆盖 | 高 | Markdown 渲染点移除原 `prose` 主题类，改用 Things 专用类 |
| 主题 CSS 体积增加 | 前端 bundle 变大 | 中 | 仅在全局样式中引入一个作用域 CSS 文件，避免重复注入 |

## 7. 验收标准

| 编号 | 验收项 | 通过标准 |
| --- | --- | --- |
| AC-1 | 默认主题 | 所有前端 Markdown 渲染场景无需用户操作即使用 Things 风格 |
| AC-2 | 样式作用域 | 首页、导航、其他非 Markdown 模块不被 Things CSS 污染 |
| AC-3 | Markdown 增强 | GFM 表格/任务、`==高亮==`、`[[内部链接]]`、`#标签`、扩展任务状态可渲染 |
| AC-4 | 许可证 | 仓库内包含上游 MIT 许可证和来源说明 |
| AC-5 | 构建部署 | `npm run build` 通过，frontend 更新到 3000 |
| AC-6 | 症状级验证 | 浏览器访问目标 Article 页面，能看到 Things 风格与增强语法渲染结果 |

## 8. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无阻塞，主题 MIT 许可允许复用。
- 是否存在阻塞: 暂无。
