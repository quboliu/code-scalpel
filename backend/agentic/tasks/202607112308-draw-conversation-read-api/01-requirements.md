# 01 需求分析 — Draw 面会话读取 API（会话持久化第一波，P 级：公共接口变更）

## 背景
studio AI 面板会话刷新/切文件即丢。调研结论（《studio出图质量与会话持久化融合方案-20260711.md》§二）：draw 面每轮全轨迹**已在服务端落库**（conversations/conversation_messages，scope=`{surface:"draw", entity_id:diagram_set_id, user_id}`），丢失根因是前端 convId 一次性 + **draw 面没有任何读取端点**。方案 C（会话一等实体+文件锚定）第一波先补后端读端点。

## 目标（三端点，全部挂既有 Bearer auth）
1. `GET /api/v1/draw-agent/conversations?diagram_set_id=<uuid>&limit=<n>`：当前用户 draw 面会话列表，可按 entity 过滤，`last_message_at` 倒序。
2. `GET /api/v1/draw-agent/conversations/:id`：owner 校验（非 owner 404），返回会话头 + 全量消息行（id/parent_id/role/content 块/created_at），供前端投影回放。
3. `DELETE /api/v1/draw-agent/conversations/:id`：owner 校验，级联删消息（store 现成）。

## 非目标
前端收编/回放 UI（第二波）、rename、多端同步、space(path 型)文件锚定、限流（另行）。

## 用户故事
作为 studio 用户，我切走再切回文件、或刷新页面后，AI 面板能列出并回放我在这张图上的历史会话，继续多轮修改不失忆。

## 验收
- 单测：store 层 entity 过滤 + handler 三端点（owner 404 语义、级联删）。
- `make gate` 绿；部署后 curl 冒烟（列表/回放/删除 + 非 owner 404）。
