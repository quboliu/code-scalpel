# 01 需求分析 — AiPanel 会话持久化前端收编（方案 C 第二波）

## 背景
studio AI 面板会话刷新/切文件即丢。后端读端点已就绪（BE task 202607112308：list/replay/delete 三端点 + 统一会话存储本已每轮落库）。本任务收编前端 convId 生命周期并做历史回放。

## 目标（方案 C：会话一等实体 + 文件锚定 + 一文件多会话）
1. 切文件/刷新后自动恢复该文件最近活跃会话（服务端为真源，SPA 内存缓存加速）。
2. 历史回放投影：text 块 → 聊天气泡；画布工具调用 → 「已更新画布」标记；tool_result 载体行、[Render feedback] 内部轮次、[Canvas render status] 尾巴不进聊天流。
3. 会话切换器：历史列表（标题+相对时间）、切回、新会话、删除；/clear 语义从「销毁」改为「归档并新建」。
4. **硬约束**：D-1/D-6 安全钉子保持绿（切文件中断 in-flight、迟到写入丢弃）；**回放绝不写画布**（画布真源=文件当前源码）。

## 非目标
space(path 型)文件（无 diagram_set 锚，面板本就降级）、markdown 文档（doc-creation 另一 surface）、多端实时同步、会话重命名。

## 验收
- 单测：投影规则（drawConversations.test.ts）。
- ST：COVERAGE 登记 N-1~N-4 并实现（N-1 API 回归钉子；N-2/3/4 UI 串联）；D 组保持绿；smoke 4/4。
- `npm run check` + `npm run gate` 绿；部署后真实 UI 走通。
