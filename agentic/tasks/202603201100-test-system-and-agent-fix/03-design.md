# 方案设计

## 一、Agent Engine Bug 修复

### 方案
1. 在 `executeStrategy` 和 `executeFreeForm` 入口加 `defer` 恢复 panic 并设置 session 为 failed
2. SetRunning 失败时也设置 session 为 failed
3. 补充 context 超时后的兜底清理

## 二、测试体系建设

### 架构设计

```
tests/
├── e2e/                    # 端到端测试（需要完整部署）
│   └── full_flow_test.go   # gin.zip 全流程测试
├── integration/            # 集成测试（需要 Docker 基础设施）
│   └── api_test.go         # API 端点集成测试
└── testutil/               # 共享测试工具
    └── helpers.go          # HTTP client helpers、断言函数等

pkg/
├── agent/
│   └── engine_test.go      # 增强：超时、panic 恢复测试
├── api/
│   ├── project/
│   │   └── handler_test.go # 项目 CRUD handler 测试
│   ├── upload/
│   │   └── handler_test.go # 上传流程 handler 测试
│   └── agent/
│       └── handler_test.go # Agent API handler 测试
└── ...
```

### 测试分层

| 层级 | 目录 | 运行命令 | 依赖 |
|------|------|---------|------|
| 单元测试 | `pkg/*_test.go` | `make test-unit` | 无外部依赖 |
| 集成测试 | `tests/integration/` | `make test-integration` | Docker 基础设施 |
| E2E 测试 | `tests/e2e/` | `make test-e2e` | 完整部署 |
| 全部 | - | `make test-all` | 完整部署 |

### Makefile targets

```makefile
test-unit:        仅跑单元测试（不需要外部依赖）
test-integration: 跑集成测试（需要 Docker 基础设施）
test-e2e:         跑端到端测试（需要完整部署）
test-all:         跑所有测试
test-coverage:    生成覆盖率报告
```

### 核心测试用例设计

#### E2E 全流程测试（gin.zip）
1. 登录获取 token
2. 创建项目
3. 获取上传 URL
4. 上传 gin.zip 到 MinIO
5. 确认上传
6. 触发分析
7. 轮询等待分析完成
8. 验证图谱节点和边数量
9. 验证文件树
10. 清理（删除项目）

#### API 端点测试
- Auth: 注册、登录、token 验证
- Projects: CRUD、权限校验
- Upload: URL 获取、上传确认
- Jobs: 列表查询
- Graph: 图谱数据查询
- Files: 文件树、文件内容
- Agent: session 创建、查询、取消

#### Agent Engine 单元测试增强
- 超时后 session 状态回收
- panic 恢复
- SetRunning 失败处理
- 取消正在运行的 session

## 变更点清单
1. `pkg/agent/engine.go` — bug 修复
2. `pkg/agent/engine_test.go` — 增强测试
3. `tests/e2e/full_flow_test.go` — 新增 E2E 测试
4. `tests/integration/api_test.go` — 新增 API 集成测试
5. `tests/testutil/helpers.go` — 新增测试工具
6. `Makefile` — 新增测试 targets

## 回滚方案
测试代码为新增文件，删除即可。engine.go 改动可 git revert。
