# 交付总结

专用持久 VM `code-scalpel` 的 Web 全栈部署与固定 Gin 样例验收已完成。当前登录入口为 http://172.20.96.122:8000/login，Gin Codeset 为 83afa9c7-5cc6-49f5-9256-6a7475587431。用户已确认从 Mac 打开当前地址；自动浏览器登录通过。用户尚未亲自登录，已按请求提供网页登录账号与测试密码，不将其记为人工登录通过。

本次修复了部署镜像与前端字体构建、MinIO 非交互初始化、启动完成依赖、Gin 离线依赖缓存、Go runner 地址空间限制、外部字段触发的指纹失败，以及协同端点与快照保存链路。Gin 的 Engine 和 ServeHTTP 已在图谱中查到，并能定位到真实源码。完整 `make gate` 通过：后端覆盖率 47.3%（门槛 45%），前端 1536 项测试与生产构建通过。协同双客户端同步与持久快照恢复、对象存储签名上传、三种 SVG 渲染、本地向量及真实语言模型请求均有回执。

源码位于 `/workspace/projects/code-scalpel`，BUILD 位于 `/home/admin/BUILD/projs/code-scalpel`。日常操作见 `deployments/README.vm.md`，完整过程和限制见本任务 04。25 个常驻服务正常运行，3 个初始化任务完成，guest 的 stack unit 已启用并通过幂等启动验证；Mac 宿主机的 VM 自启未配置。保持 VM 运行，不删除数据、不重建、不生成 checkpoint。桌面版仍按用户决定搁置。

API key 在 VM 内仅保存于受限 BUILD 秘密文件，未输出或提交，也不进入前端。网页登录信息单独保存在受限 management/access.txt。提交范围仅含本次部署、修复与验收，作者使用 quboliu；当前 VM 未配置 GitHub 认证，远端检查失败，因此不复制其他机器凭证，尚未推送。此限制不影响已部署 Web 的运行与后续本地开发。

回滚时通过同一 Compose wrapper 停止本栈，保留 BUILD，再恢复上一版配置与镜像；无数据库结构变更、无历史重写。其他语言 Worker 已部署，本次未对全部语言和所有产品界面声称全面正确性验收。
