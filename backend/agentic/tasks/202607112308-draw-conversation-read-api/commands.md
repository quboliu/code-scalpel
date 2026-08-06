# commands.md

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | Read/grep（cody/handler.go、conversation_store.go、drawchat/handler.go、router.go、loop.go、conversation.go 模型） | 现状取证：Cody 三端点模板、store API、draw surface="draw" + entity=diagram_set_id、路由注册点 | 成功 |
| 2 | Edit conversation_store.go | 新增 ListConversationsBySurfaceEntity（可选 entity 过滤，不改既有签名） | 成功 |
| 3 | Write pkg/api/drawchat/conversations_handler.go | 三端点：list（entity/limit 校验）、get（owner+surface 双重 404 + 消息投影 DTO）、delete（owner+surface 守卫） | 成功 |
| 4 | Edit router.go ×2 | 装配 NewConversationsHandler(agent.NewConversationStore(r.db)) + RegisterRoutes | 成功 |
| 5 | cat >> conversation_store_test.go | TestListConversationsBySurfaceEntity（entity 过滤/跨用户/跨 surface） | 通过 |
| 6 | Write conversations_handler_test.go | 三端点 handler 测试（401/400/404/200、非 owner、跨 surface、回放内容透传、重复删） | 通过 |
| 7 | go build ./... + go test drawchat/agent | 编译与包测试 | 全绿 |
| 8 | gofmt -w（gate 首轮抓到注释对齐） | 格式修复 | 成功 |
| 9 | make gate | 提交前唯一本地质量门 | 见 04-verification |
| 10 | 部署后 curl 冒烟 | 列表/回放/删除 + 鉴权语义真实端点验证 | 见 04-verification |
