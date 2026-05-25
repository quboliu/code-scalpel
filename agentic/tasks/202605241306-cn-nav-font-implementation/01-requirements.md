# 需求分析

## 文档信息

- Task ID: 202605241306-cn-nav-font-implementation
- 日期: 2026-05-24
- 任务级别: A 级

## 需求背景

用户确认开始实施上一轮中文导航字体调研方案。上一轮任务 `202605241239-cn-nav-font-research` 已给出结论：顶部导航中文当前依赖系统 fallback，`15px / 500 / 24px` 在 HuggingFace 风格导航中偏硬、偏松，推荐使用 `Noto Sans SC` 并将导航规格调整为 `14px / 500 / 20px`。

## 目标与非目标

目标：

- 引入 `Noto Sans SC` 作为顶部导航中文 Web 字体。
- 保持英文继续优先使用 `Source Sans Pro`。
- 将顶部导航文字规格调整为 `14px / 500 / 20px / letter-spacing 0`。
- 验证 computed style、截图效果、构建与部署结果。
- 完成提交和推送。

非目标：

- 不做全站中文字体替换。
- 不调整卡片、标题、正文、按钮等非顶部导航区域的字体规格。
- 不改动后端、接口、数据库或鉴权逻辑。

## 输入输出

输入：

- 调研文档：`tasks/202605241239-cn-nav-font-research/05-delivery.md`
- 当前导航组件：`web/app/src/components/layout/top-navbar.tsx`
- 当前根布局：`web/app/src/app/layout.tsx`
- 当前全局样式：`web/app/src/app/globals.css`

输出：

- `@fontsource/noto-sans-sc` 依赖与 lockfile 更新。
- 顶部导航使用明确中文字体 token。
- 顶部导航文字视觉更轻、更紧凑。
- 构建、部署和截图验证证据。

## 影响范围

- 顶部导航桌面菜单项。
- 字体资源加载。
- `package.json` 与 `package-lock.json`。

## 约束条件

- 先完成需求、现状、设计文档后再改代码。
- 文档使用新加坡中文。
- 不扩大为全站字体重构。
- 仅引入必要字重，避免中文字体资源过度膨胀。

## 风险点

- 中文字体包体比拉丁字体大，会增加字体资源。
- 若字体加载后发生替换，可能有轻微视觉跳动。
- 顶部导航字号缩小可能影响可读性，需要截图确认。

## 验收标准

- `/skills` 顶部导航 computed style 显示：
  - `font-family` 包含 `Noto Sans SC`
  - `font-size` 为 `14px`
  - `font-weight` 为 `500`
  - `line-height` 为 `20px`
  - `letter-spacing` 为 `0px` 或 normal 等效 0
- `npm run build` 通过。
- Docker frontend 重新部署成功。
- 浏览器截图保留到任务目录。
- Git commit message 包含 `task: 202605241306-cn-nav-font-implementation`。
