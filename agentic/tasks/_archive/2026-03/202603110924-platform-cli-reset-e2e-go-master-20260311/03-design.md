# 202603110924-platform-cli-reset-e2e-go-master-20260311 方案设计

## 候选方案对比

### 方案 A：直接在当前运行环境上做 CLI 验证

优点：

- 最快
- 无需重建环境

缺点：

- 不符合用户“先彻底重置”的明确要求
- 历史数据会影响验证结论

### 方案 B：彻底重置本地栈后，CLI-first 做完整 E2E

优点：

- 符合用户要求
- 验证基线干净
- 更能暴露冷启动、迁移、初始化、上传、分析的真实问题

缺点：

- 破坏性强
- 耗时更长

### 方案 C：重置后直接走 API

优点：

- 可绕过 CLI 能力限制

缺点：

- 弱化了用户优先验证平台 CLI 的目标

## 最终方案与选择理由

选择方案 B，并保留方案 C 作为降级路径。

执行原则：

- 优先使用平台 CLI
- 只有当 CLI 在关键路径缺少功能或实际阻塞时，才退回 API
- 退回 API 时必须明确记录原因和影响

## 变更点清单

1. 清理当前 compose 栈、容器、网络、卷
2. 重新构建并启动核心服务
3. 健康检查与管理员登录验证
4. 用平台 CLI 完成项目创建、上传、分析、查询
5. 对图谱与文件能力做结果检查
6. 记录 CLI 缺口或阻塞

## 接口/数据结构/配置变更

- 默认不做代码和接口变更
- 若 CLI 缺口严重且补齐成本低，可在需求范围内补一轮 CLI
- 若不改 CLI，则允许直接调用已有 API 作为补充验证

## 兼容性影响

- 仅影响本地测试环境
- 本地所有历史数据会被清空
- 不影响仓库代码的生产兼容性

## 回滚方案

本次为环境重置任务，不存在“恢复旧数据”的真正回滚能力。

可执行的恢复动作只有：

1. 重新 `docker compose up -d --build`
2. 让系统重新完成迁移和初始化
3. 重新上传测试数据或重新创建项目

因此必须明确：卷删除后，旧数据不可恢复。

## 验证方案

- `docker compose down -v --remove-orphans`
- `docker compose up -d --build`
- 健康检查：
  - `docker compose ps`
  - `curl http://localhost:8080/health`
- CLI 路径：
  - `auth login`
  - `projects create`
  - `projects upload`
  - `projects analyze --wait`
  - `projects jobs`
  - `jobs get`
  - `projects graph`
  - `projects files tree`
  - `projects files content`
- 若 CLI 阻塞，再补 API 验证并记录原因
