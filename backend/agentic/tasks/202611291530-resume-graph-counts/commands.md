# 命令记录
| 操作 | 用途与结果 |
| --- | --- |
| Basic Memory 搜索、读取专用 VM 管理记录、Tart get/run | 确认旧部署和持久磁盘，以原挂载和网络恢复服务。 |
| HTTP 就绪检查、Chromium 登录与 Gin 浏览 | 就绪、源码、搜索和图谱均可访问。 |
| 登录后读取项目、图目录、统计、邻居及单跳路径 | 复现统计与路径返回基础类型，以及列表计数错误。 |
| 通过项目 Agent ask 提问 | 公开 Gin 样例实际调用 search_entities，回答定位 gin.go 中的 ServeHTTP。 |
| make gate、make deployment-path-test、make deployment-path-check | 首轮修正 range 复制及 TS 测试输入。最终质量门退出 0。 |
| scripts/test-stack.sh up / env-full、go test -tags=integration、scripts/test-stack.sh down | 修复镜像、迁移编译、测试被静默跳过、认证限流和陈旧技能夹具后，26 个顶层及 28 个子用例全部通过。仅清理本次隔离栈。 |
| scripts/vm-deploy.sh build server frontend / up -d --no-deps --wait | 保留前版镜像后更新主栈的 API 和 Web。真实 API、浏览器和图读取复查通过。 |
| git ls-remote --heads origin main | 专用 VM 没有私库的 HTTPS 凭证，未推送。 |
