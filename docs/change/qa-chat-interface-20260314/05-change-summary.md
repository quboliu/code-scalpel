# 修改说明

## 改了什么
将 Q&A 页面从 iframe 替换为原生 React 聊天界面。

## 为什么这么改
iframe 方式无法与主应用共享状态和样式，用户体验不佳。原生实现提供更好的交互和一致的视觉风格。

## 改动文件
1. `web/app/src/app/(dashboard)/graph-db/[codesetId]/qa/page.tsx` - 完全重写
2. `web/app/src/lib/i18n.tsx` - 添加 10 个新翻译 key（英文 + 中文）

## 配置/接口变更
- 无后端变更
- 新增 i18n key：`graphDb.qaPlaceholder`、`graphDb.qaEmpty`、`graphDb.qaExamples`、`graphDb.qaSend`、`graphDb.qaCypher`、`graphDb.qaRows`、`graphDb.qaSources`、`graphDb.qaError`、`graphDb.qaThinking`

## 回滚预案
恢复 `page.tsx` 为 iframe 版本，删除 i18n 新增 key 即可。

## 已知限制
- 使用同步 `api.graph.qa` 而非流式 `qaStream`，长时间查询时用户需等待完整响应
- 消息历史仅保存在内存中，刷新页面后清空
- 结果表格超过 50 行时截断展示
