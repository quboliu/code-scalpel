# 需求分析

## 背景

用户要求把 Code Scalpel 的 5 个 Next.js + Tailwind 页面向 Hugging Face 视觉语言收敛，并明确以已提交的 `hf/` 共享设计系统与 `/codesets` 等金标准页面为参考。本次只改展示层，必须保留所有功能、数据获取、状态、交互和中英双语能力。

## 目标

- 将 `login`、`register` 改成亮底、居中、简洁的 HF 风格认证卡片。
- 将 `tack`、`tasks`、`assistant` 页面向 `PageHeader`、`FilterRail`、`AssetGrid`、`AssetCard` 等共享组件靠拢。
- 保留所有现有表单字段、校验、提交、跳转、数据请求、轮询、筛选、列表、操作按钮、错误和空状态。
- 去除认证页和概览页的金色/琥珀主题感，主按钮继续走黑色 `bg-primary`。

## 非目标

- 不改业务逻辑、接口契约、数据模型、鉴权流程、全局样式、Tailwind 配置。
- 不扩展或重写 `hf/` 设计系统，除非目标页无法表达原有功能。
- 不运行 Docker、构建、安装依赖或提交 Git。

## 用户故事

- 作为登录用户，我可以在更接近 HF 风格的页面里继续登录、注册、切换语言和往返登录/注册链接。
- 作为 TACK 用户，我可以继续进入工具、技能、工作流、记忆、Hooks、LLM 配置，并看到原本统计。
- 作为任务观察用户，我可以继续查看 KPI、运行中任务、分类摘要、卡住任务，并继续刷新、筛选、打开详情和停止任务。
- 作为 Cody 用户，我访问 `/assistant` 仍会直接进入全屏 Cody，会话加载逻辑不变。

## 输入输出

- 输入：现有 5 个页面源码、`docs/hf-design-system.md`、金标准列表页与 HF clone 参考文件。
- 输出：5 个页面的展示层重构，以及本任务归档文档。

## 影响范围

- 目标页面：
  - `web/app/src/app/login/page.tsx`
  - `web/app/src/app/register/page.tsx`
  - `web/app/src/app/(dashboard)/tack/page.tsx`
  - `web/app/src/app/(dashboard)/tasks/page.tsx`
  - `web/app/src/app/(dashboard)/assistant/page.tsx`
- 任务文档：
  - `agentic/tasks/202606211333-hf-refactor-five-pages/`

## 约束

- 必须先分析、设计，再实施。
- 不运行 `docker`、`npm install`、构建命令。
- 不改其它页面或全局文件。
- 新增文案必须保留中英双语路径。
- 不得删除功能或用视觉简化替代真实能力。

## 风险

- `tack` 与 `tasks` 的页面标题和 tabs 在 layout 内，本次按用户指定只改 page 文件，可能形成页面内二级 header；设计上作为当前概览面板 header 处理。
- `assistant` 是 Cody 全屏 overlay 的路由触发页，不适合改成真正列表页；只能在 overlay 背后补轻量 HF fallback，不应替换 Cody。
- 不能运行构建或截图验证，类型错误只能靠静态阅读和局部检查规避。

## 验收

- 5 个目标文件已完成展示层重构。
- `hf/` 组件得到复用，且无非必要扩展。
- 每页功能保持说明清楚。
- 未触碰全局样式、Tailwind 配置、其它页面。
- 记录无法执行构建/截图验证的原因。
