# 需求分析

## 文档信息

- Task ID: 202605201047-codeset-upload-into-overview
- 任务分级: A 级（常规前端功能改造，多文件改动）
- 日期: 2026-05-20

## 需求背景

代码集详情页（`/codesets/[id]`）下挂有多个并列子标签页：概览、上传、图谱、文件、问答、智能体、性能分析。
其中「上传」单独占用一个标签页 `/codesets/[id]/upload`。上传源码属于低频一次性操作，没必要长期占据顶层子导航的一个标签位，造成导航冗长、信息层级不合理。

「概览」页面本身已经存在「上传源码」入口（页头按钮 + 空状态下的按钮），目前点击后跳转到独立上传页。把上传能力收进概览页的弹窗更符合「概览即操作中心」的交互预期。

## 目标

- 「上传」不再作为独立标签页出现在代码集子导航中。
- 「概览」页的「上传源码」入口由「跳转到上传页」改为「打开上传弹窗（modal/dialog）」。
- 把原 `/codesets/[id]/upload` 页面的完整上传能力（文件选择、大小/类型校验、进度、调用后端接口、成功/失败处理）搬进弹窗。
- `/codesets/[id]/upload` 旧路由保留但改为重定向到概览页，避免历史书签 404。

## 非目标

- 不修改上传相关的后端接口与逻辑（沿用 `api.upload.getUrl / uploadToS3 / confirm`）。
- 不调整其它子标签页。
- 不改动上传的业务规则（仍限 `.zip`、最大 100MB）。
- 不做上传弹窗的视觉风格大改造，仅做必要的弹窗适配。

## 输入输出

- 输入: 用户在概览页点击「上传源码」按钮（页头 / 空状态）。
- 输出: 弹出上传弹窗，用户在弹窗内选择 ZIP 并完成上传；成功后弹窗内提示成功并刷新概览页相关查询（项目信息、任务列表）。

## 影响范围

- 前端代码集详情模块：
  - `web/app/src/app/(dashboard)/codesets/[id]/layout.tsx`（子导航 tab 定义）
  - `web/app/src/app/(dashboard)/codesets/[id]/page.tsx`（概览页，上传入口）
  - `web/app/src/app/(dashboard)/codesets/[id]/upload/page.tsx`（旧上传页 → 重定向）
  - 新增上传弹窗组件文件
- 后端: 无改动。
- 共享文件: 不改 `package.json`、`api.ts`、`i18n.tsx`（沿用既有 `upload.*` 文案 key，且 `@radix-ui/react-dialog` 已是依赖）。

## 约束条件

- 必须复用项目已有的 `@/components/ui/dialog`（基于 `@radix-ui/react-dialog`，已在 `package.json` 中）。
- 必须复用既有的 `upload.*` i18n 文案 key，避免改动共享的 `i18n.tsx`。
- 上传中弹窗不能被随意关闭导致流程中断（上传/确认阶段禁用关闭）。
- `next build` 全量类型检查必须通过。
- 禁止运行 `docker compose`。

## 风险点

- 弹窗在上传中途被关闭会中断 mutation：需在 `uploading`/`confirming` 阶段禁用关闭交互。
- 多个 agent 并行改动同一仓库：本任务仅触碰代码集详情模块下的 4 个文件，不碰共享文件，冲突风险低。
- 旧路由重定向需与项目既有做法（`analysis-templates` 的 `redirect()` 服务端组件）保持一致。

## 验收标准

1. 代码集子导航中不再出现「上传」标签。
2. 概览页点击「上传源码」（页头按钮、空状态按钮）打开上传弹窗。
3. 弹窗内可完成完整上传流程：选择 ZIP → 校验 → 上传 → 确认 → 成功提示。
4. 上传成功后概览页的项目信息/任务列表查询被刷新。
5. 访问 `/codesets/[id]/upload` 自动重定向到 `/codesets/[id]`，不出现 404。
6. `cd web/app && npm run build` 通过。
