# 交付总结

本次问题的根因是 `codescalpel-server` 与 `codescalpel-frontend` 容器实体不存在；Docker daemon 开机自启正常，主栈依赖服务也已恢复，但入口服务上一轮被 `docker rm -f` 移除后用裸 `docker run` 重建，导致生命周期脱离 `deployments` compose project。

已按用户要求不引入 systemd oneshot，而是将入口服务重新用 `deployments/docker-compose.yml` 创建并启动。当前两个入口容器均具备 compose 标签 `project=deployments` / `service=server|frontend`，restart policy 为 `unless-stopped`。

验证结果：`8080/health` 返回 healthy，`3000` 图谱页面返回 200，`3002` 预览端口仍关闭。

闭环结论：已完成 Compose 维度的彻底修复。后续主服务部署必须继续使用 `docker compose -p deployments -f deployments/docker-compose.yml up -d ...`，不要再用裸 `docker run` 替换主入口容器。
