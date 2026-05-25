# 部署与验证

## 文档信息

- Task ID: 202605242300-space-editor-padding-control
- 日期: 2026-05-24

## 构建检查

- `docker compose up -d --build frontend` ✅ 后台 bgh5449yx 退出码 0

## 单元/集成测试

- `npx vitest run src/__tests__/space/` —— **25/25 通过**

## 症状级验证（puppeteer + chromium headless）

脚本：`/tmp/puppeteer_check/space_padding_control_smoke.mjs`

### 流程 + 结果

| 步骤 | 期望 | 实测 |
| --- | --- | --- |
| 1. 进入 Space 默认 markdown 文件 | CSS var = 12px, plate-editor padding = 12px | ✅ `--space-editor-pad-x: 12px`, `paddingInlineStart: 12px` |
| 2. 找到"边距 12px"按钮并点击 | 按钮存在且可点 | ✅ `clicked control button: 边距 12px` |
| 3. 触发滑块 `value=40` 的 input event | CSS var → 40px, editor padding → 40px, localStorage = "40" | ✅ 三项全部满足 |
| 4. 切到 Read 模式 | Read 也用 things-fullwidth + 40px padding（与 Live 一致） | ✅ `tm_padding_inline_start: 40px`, `max-width: 100%`, className 含 `things-fullwidth` |
| 5. 重载页面 | CSS var 恢复 40px（localStorage 持久化） | ✅ `css_var_value: 40px, stored: 40` |
| 6. 点"重置"按钮 | localStorage 回到 12 | ✅ `stored: 12` |

### 关键证据原文

```
==== Live default (12px) ====
{ "css_var_value": "12px", "inline_style": "--space-editor-pad-x: 12px;",
  "editor_padding_inline_start": "12px" }

==== Live after slide to 40 ====
{ "css_var_value": "40px", "editor_padding_inline_start": "40px" }
localStorage value: 40

==== Read after slide to 40 ====
{ "rendered_w": 1104, "rendered_max_width": "100%",
  "tm_padding_inline_start": "40px",
  "tm_classes": "things-markdown ... things-fullwidth prose py-1" }

==== After reload ====
{ "css_var_value": "40px", "stored": "40" }

==== After reset ====
{ "stored": "12" }
```

### 解读

- Live + Read 在同一 padding 值下视觉一致：两者都用 `things-fullwidth`，`max-width: 100%`，`paddingInline` 相同
- CSS variable 注入路径（SpaceShell `<section>` → 所有 markdown 编辑器子代）work
- localStorage 读 / 写 / 校验范围 / 重置 全 OK
- SSR hydration 无报错（pageerror 监听 0 报错）

## 无法完成的部分

- 没新增 vitest 用例（CSS var + localStorage + popover 交互在 jsdom 下复现复杂；puppeteer 端到端已经覆盖核心路径）
- TypeScript `tsc --noEmit` 全仓不相关报错（`__tests__/tasks/services-i18n.test.tsx`）跳过

## 风险残留

- 用户调到 0 会让内容直接贴边，可能很难看 —— 设计上接受（用户自己负责审美）
- 极宽屏 + 极小 padding 行长过长 —— 同上
- popover 点击 outside 关闭依赖 mousedown 监听，touch 设备可能行为略不同 —— 桌面端为主，本轮接受
