# 需求分析

## 需求背景

电脑重启后，Docker 容器显示都在运行，但登录失败，提示"登录失败，请重试"。
排查发现 PostgreSQL、Neo4j、MinIO 三个基础设施服务没有配置 `restart` 策略，
系统重启后它们退出（Exit 255）不会自动恢复，导致依赖它们的应用服务持续连接失败。

## 目标

- 确保所有服务在系统重启后自动恢复运行
- 确保基础设施服务先于应用服务就绪

## 非目标

- 不涉及应用层重连逻辑改造（现有 restart 机制已能处理）
- 不涉及高可用或集群部署

## 输入输出

- 输入：`deployments/docker-compose.yml`
- 输出：修改后的 docker-compose.yml，基础设施服务增加 restart 策略

## 影响范围

- docker-compose.yml 中的 postgres、neo4j、minio 服务定义

## 约束条件

- 不改变现有网络、卷、端口映射
- 不影响 `minio-init` 的一次性执行语义

## 风险点

- 无。仅添加 restart 策略，不影响运行时行为

## 验收标准

1. postgres、neo4j、minio 配置 `restart: unless-stopped`
2. 执行 `docker compose down && docker compose up -d` 后所有服务正常
3. 模拟重启场景（stop 基础设施 → up）后应用服务能自动恢复
