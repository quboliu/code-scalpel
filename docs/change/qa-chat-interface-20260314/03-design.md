# 方案设计

## 最终方案
完全重写 `page.tsx`，使用原生 React 组件构建聊天界面。

## 选择理由
- 用户明确要求替换 iframe
- API 层已就绪，无需额外后端改动
- 项目 UI 组件库完善，可直接复用

## 变更点清单
1. 重写 `web/app/src/app/(dashboard)/graph-db/[codesetId]/qa/page.tsx`
2. 在 `web/app/src/lib/i18n.tsx` 中添加新翻译 key

## 技术设计

### 状态管理
- `messages`: 消息数组，包含 `role`、`content`、`cypher`、`rows`、`columns`、`sources`、`error`
- `input`: 当前输入文本
- `useMutation` 管理 API 调用状态

### UI 结构
- 外层：flex 列布局，占满可用高度
- 消息区域：flex-1 可滚动区域
- 输入区域：固定底部，包含输入框和发送按钮

### 消息渲染
- 用户消息：右对齐，muted 背景
- AI 消息：左对齐，Card 样式，包含答案、可折叠 Cypher、表格、源文件

### 空状态
- 居中显示图标和描述文字
- 3-4 个可点击示例问题

## 兼容性影响
- 无破坏性变更，仅替换前端展示
- API 调用方式不变

## 回滚方案
- 恢复 iframe 实现即可
