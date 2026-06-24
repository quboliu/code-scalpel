# 需求分析

## 需求背景
当前 Q&A 页面使用 iframe 加载外部页面，需要替换为原生 React 聊天界面，以提升用户体验和可维护性。

## 目标
- 将 iframe 替换为原生聊天式 Q&A 界面
- 支持对话历史记录展示
- 支持 Cypher 查询结果、源文件引用的展示

## 非目标
- 不涉及后端 API 改动
- 不涉及流式（SSE）调用（使用同步 `api.graph.qa`）

## 输入输出
- 输入：用户自然语言问题
- 输出：AI 回答、Cypher 查询、结果表格、源文件引用

## 影响范围
- 仅影响 `web/app/src/app/(dashboard)/graph-db/[codesetId]/qa/page.tsx`
- 可能需要在 i18n 中添加新的翻译 key

## 约束条件
- 使用已有 UI 组件（Button、Card、ScrollArea、Input）
- 使用 `@tanstack/react-query` 的 `useMutation`
- 使用项目已有的 `api.graph.qa` 方法

## 验收标准
1. 聊天界面正常渲染，用户消息右对齐，AI 消息左对齐
2. AI 回答包含答案文本、可折叠 Cypher、结果表格、源文件引用
3. 空状态显示示例问题
4. 发送消息时输入框禁用
5. 自动滚动到底部
