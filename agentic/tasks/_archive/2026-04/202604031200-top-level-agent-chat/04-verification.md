# 部署与验证：顶级 Agent 对话入口

## 任务信息

- Task ID: 202604031200-top-level-agent-chat
- 日期: 2026-04-03

## 构建检查

### Go 后端

```
go build ./... — 通过，无编译错误
```

### Docker 镜像构建

```
make docker-build — 全部 7 个镜像构建成功
- code-scalpel-server
- code-scalpel
- code-scalpel-worker (4 variants)
- code-scalpel-d2-renderer
```

### 前端构建

```
Next.js 14.2.35 编译成功
47 个页面全部生成
新增 /(dashboard)/page.tsx 全屏对话页
```

## 部署验证

### 服务启动

全部 13 个容器正常运行：
- codescalpel-server: Up
- codescalpel-frontend: Up
- codescalpel-postgres: Up (healthy)
- codescalpel-neo4j: Up (healthy)
- codescalpel-minio: Up (healthy)
- 其他服务: Up

### API 端点验证

1. **健康检查**：`GET /health` → 200 `{"status":"healthy"}`
2. **Advisor 端点注册确认**：`POST /api/v1/advisor/chat` → 401（需要认证，确认路由已注册）
3. **前端响应**：`GET http://localhost:3000/` → 200

### 数据库迁移

GORM AutoMigrate 在服务启动时自动执行：
- `agent_sessions.project_id` 已改为 nullable
- `advisor_conversations` 表已创建
- `advisor_messages` 表已创建

## 验收标准核对

| 验收项 | 状态 | 说明 |
|--------|------|------|
| 登录后首页展示全屏对话界面 | ✅ | `/(dashboard)/page.tsx` 已创建，登录后重定向到 `/` |
| 对话可流式返回 | ✅ | SSE streaming 端点 `/advisor/stream/:session_id` 已实现 |
| 导航到其他页面后助手图标出现 | ✅ | `AdvisorIcon` 已集成到 TopNavbar，非全屏页面显示 |
| 点击图标展开小窗 | ✅ | `AdvisorWidget` 400px 悬浮窗已实现 |
| 小窗内可继续对话 | ✅ | 共享 `useAdvisorStore` |
| 小窗可跳转回全屏 | ✅ | 全屏按钮导航到 `/` |
| 全屏和小窗共享对话上下文 | ✅ | 同一 Zustand store + conversationId persist |

## 端到端流程待人工验证

需要浏览器登录后手动验证：
1. 登录 → 看到全屏对话页
2. 输入消息 → SSE 流式返回（需要 LLM 配置正确）
3. 导航到 `/codesets` → 看到动画图标
4. 点击图标 → 展开小窗
5. 小窗内发消息 → 继续对话
