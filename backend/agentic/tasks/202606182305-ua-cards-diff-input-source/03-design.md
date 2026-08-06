# 设计方案

## 候选方案

### 方案 A：只继续使用 URL 参数

实现成本最低，但无法满足用户在页面内操作的需要，也不利于后续真实工作流。

### 方案 B：新增前端差异输入面板

在现有 Diff 控件旁边增加一个输入弹层，用户粘贴文件路径后立即写入 hook 状态和 localStorage。URL 参数仍作为初始化最高优先级。该方案不需要等待后端接口，能形成完整可用闭环。

### 方案 C：立即新增后端 diff API

可以更接近最终真实来源，但当前后端尚无统一 commit / patch 输入模型。过早加 API 容易把临时输入格式固化成公共接口。

## 最终方案

采用方案 B。

## 变更点

- `cardsDiffOverlay.ts`
  - 抽出并导出文本解析函数，供 hook 和测试复用。
- `useCardsDiffOverlay.ts`
  - 暴露 `changedFiles`、`applyChangedFilesText`、`clearChangedFiles`。
  - apply 时规范化输入并持久化 localStorage。
  - clear 时清空状态、关闭 diff 模式、删除 localStorage。
- `CardsDiffToggle.tsx`
  - 增加输入弹层按钮。
  - 弹层包含 textarea、文件数量、应用和清空按钮。
  - 支持外部点击与 Esc 关闭。
- `CardsHeader.tsx` / `CardsGraphView.tsx`
  - 传递新增 diff 输入回调。
- `locales.ts`
  - 增加中英文差异输入文案。
- `cards.module.css`
  - 增加输入弹层样式，复用 Cards 现有暗色浮层视觉。
- 测试
  - parser 单测覆盖混合分隔、JSON 和去重。
  - component 单测覆盖输入、应用和清空交互。

## 兼容性

- URL 参数优先级保持不变。
- localStorage key 不变。
- 不改变 overlay 输出结构。
- 不改变已有 diff 摘要和导出调用。

## 回滚方案

回滚本任务 commit 后，Cards 差异能力退回 URL / localStorage 隐式输入，不影响原有 Cards 基础视图。

## 验证方案

- 跑相关 Vitest。
- 跑 `npx tsc --noEmit`。
- 跑前端 lint。
- 跑生产构建。
- 部署到 3000。
- 使用真实浏览器页面验证：
  - 打开 Cards。
  - 通过新面板输入 `pkg/agent/tool.go`。
  - 确认 diff summary 和图例出现。
  - 清空后确认 diff 消失。
  - 检查 console error 为 0。
