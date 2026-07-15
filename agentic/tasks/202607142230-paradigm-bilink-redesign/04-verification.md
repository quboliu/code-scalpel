# 04 部署与验证：范式双链 S1 后端骨架

- **task-id**：202607142230-paradigm-bilink-redesign
- **任务级别**：P
- **执行人**：Codex
- **验证环境**：本地无外部依赖单元测试与质量门；本切片按用户约束不启动 Docker、不连接 live stack

## 1. 验证矩阵

| 层级 | 命令 | 验证目标 | 实际结果 |
| --- | --- | --- | --- |
| 模型/迁移单测 | `GOCACHE=/tmp/code-scalpel-gocache go test ./internal/models ./internal/migrate` | enum 边界、三表精确列、双链唯一/查询索引、0134 幂等补表 | PASS |
| 域 service 单测 | `GOCACHE=/tmp/code-scalpel-gocache go test ./pkg/api/paradigm -count=1 -v` | CRUD owner 隔离、过滤、system 首次编辑、版本递增、三类资产双链 | PASS（6 组行为测试） |
| Race 回归 | `go test -race ./pkg/api/paradigm ./internal/models ./internal/migrate -count=1` | 新域、模型与迁移测试的竞态 | PASS |
| 授权路由门 | `go test ./pkg/api -run '^TestAuthzRouteGate$' -count=1 -v` | 11 条新路由的 owner 分类和 user ID 取得；路由地板 322 → 333 | PASS |
| OpenAPI | YAML 唯一键/$ref 检查 + `bash scripts/check-openapi-drift.sh` | 11 个 path 无幽灵路由，coverage floor 5 → 11 | PASS：11 paths / floor 11 / registered 266 |
| 定向静态检查 | `go vet` + `golangci-lint run` | 新域、模型与迁移 | PASS：0 issues |
| 本地质量门 | `GOCACHE=/tmp/code-scalpel-gocache GOLANGCI_LINT_CACHE=/tmp/code-scalpel-golangci-cache make gate` | Go 版本同步 / 命名冻结 / OpenAPI / vet / lint / 三二进制构建 / 单测覆盖率棘轮 | PASS：总覆盖率 46.2%，floor 45% |

## 2. 症状级验收场景

1. owner A 手创范式后可 Get / List / Update / Delete，owner B 对同 ID 一律不可见。
2. List 的 `target_kind` 与 `origin` 可单独和组合过滤。
3. `origin=system` 范式首次实际人工更改后 `user_edited=true`；手创/融合范式不误置。
4. 连续冻结正文产生递增版本号，各版本保留冻结时的 markdown 与创建人。
5. 范式只能链到当前 owner 的 codeset / document / diagram；重复链被拒绝，反链和资产页查询结果一致。
6. 删除范式后，其版本与双链不残留。

以上六个场景均由 `pkg/api/paradigm/service_test.go` 通过真实 GORM repository 与进程内 SQLite 手写最小 DDL 验证，全部 PASS；未使用 mock 代替持久化查询。

## 3. P 级发布与回滚核对

- 迁移：全新库与已记账旧库均有可达建表路径；任一 AutoMigrate 失败时 server fail-closed。
- 灰度：建议先对内部账户暴露新域，本 S1 无自动生成流量。
- 监控：关注迁移失败、新域 4xx/5xx、唯一索引冲突和版本冻结失败。
- 回滚：下线新路由且备份数据后，执行 `rollback.sql`，按 links → versions → paradigms 顺序删新表并撤销 0134 ledger 记录；旧范式路径未改。

## 4. 部署与真实端点症状级验证（2026-07-15，Claude 验收补录）

1. **验收复核**：Claude 逐 diff review（模型保真 / 授权面 / origin 伪造面）+ 独立重跑 `make gate` 全绿（覆盖率 46.2% ≥ 45%），三批 commit（28a4f28 / f66548a / 6c7cfc7）ff 合入 main 并推送（pre-push 钩子 gate 再过一遍）。
2. **部署**：`docker compose -f deployments/docker-compose.yml build server && up -d server`。启动日志证据：`migrate: applied id=0134_paradigm_bilink_tables elapsed=156ms`，`chain complete total=43 applied=1 skipped=42`，`Server listening :8080`。
3. **症状级冒烟**（真实边缘端点 `:8000/api/v1`，临时注册账号走用户实际路径，脚本 s1-smoke.sh，10/10 全过）：

| # | 症状 | 结果 |
| --- | --- | --- |
| ① | 注册 + 登录（Bearer） | OK |
| ② | Create 后 origin=user / visibility=private 为服务端控制值 | OK |
| ③ | List target_kind+origin 组合过滤（total=1） | OK |
| ④ | Get 详情 | OK |
| ⑤ | PATCH 更新 + FreezeVersion 两次 → version_no 1→2 递增 | OK |
| ⑥ | 建 codeset 资产 → 建链 → 反链 total=1 → by-asset 反查回同一范式 | OK |
| ⑦ | 重复建链被拒（409） | OK |
| ⑧ | diagram 类缺 engine 被拒（400，engine-bound 不变量） | OK |
| ⑨ | 账号 B 读账号 A 的范式 → 404（越权不泄露存在性） | OK |
| ⑩ | Delete → Get 404（级联删除） | OK |

首轮两处脚本侧修正（非产品缺陷）：注册字段为 `display_name`；List 响应为 `{paradigms/links/versions, total}` 包裹对象。冒烟残留：dev 栈上两个 s1smoke-* 临时账号与一个空项目，无碍。

## 5. 结论

- 本地质量门 + 部署 + 真实端点症状级验证全部通过，S1 后端骨架**验证闭环**。
- **实现/验证阻塞**：无。
- **Git 交付阻塞**：当前 worktree 的 Git 元数据位于只读 sandbox 路径 `code-scalpel/.git/worktrees/code-scalpel-paradigm-s1`；`git add/commit` 在创建 `index.lock` 前失败。工作树未出现部分暂存或伪提交。
- **未执行项**：按用户明确约束，本次不启动 Docker、不连接 live stack，因此未执行真 PostgreSQL 的 migration replay integration；测试已补三表 sentinel，`make gate` 亦明示 migration replay 按设计跳过。
- **OpenAPI 语义 validator**：本机未安装 `openapi_spec_validator`，该命令失败已记录；本地以严格 YAML 唯一键/$ref 检查和仓库漂移门通过，CI 现有 job 会安装 validator 并再校验。
