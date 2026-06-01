# 04 部署与验证

## 切片 0：CI 起隔离依赖 + fail-closed canary（已验证闭环）

### 变更文件
- `deployments/docker-compose.test-deps.yml`（新）：tmpfs 隔离依赖栈，端口偏移
- `scripts/test-stack.sh`（新）：`up|down|env`
- `tests/testutil/stack.go`（新）：`RequireTestStack` fail-closed 护栏 + env helpers
- `tests/integration/canary_test.go`（新）：四依赖真实往返 canary
- `.github/workflows/ci.yml`：新增 `integration-canary` job
- `Makefile`：新增 `test-canary` target

### 验证证据（症状级，非"代码能跑"）

| 验证项 | 命令 | 期望 | 实际 |
| --- | --- | --- | --- |
| fail-closed 护栏 | `env -u CS_TEST_STACK go test -tags=integration -run TestCanary_TestStack ./tests/integration/...` | FAIL 拒跑（非 skip） | **FAIL**：`refusing to run: CS_TEST_STACK=1 is required...` ✅ |
| 隔离栈起栈 | `scripts/test-stack.sh up` | 四依赖 healthy、独立 network/容器名 | 4 容器 `cs-test-deps-*` 全 Healthy ✅ |
| canary 正向 | `eval "$(scripts/test-stack.sh env)"; go test -tags=integration -run Canary -v ./tests/integration/...` | 四子测试全 PASS | **PASS**：postgres/neo4j/redis/minio roundtrip 全绿（0.747s）✅ |
| 焚毁干净 | `scripts/test-stack.sh down` | 容器+卷+network 全删，零残留 | `cs-test-deps-*` 残留为空 ✅ |
| 主栈无恙 | `docker ps --filter name=codescalpel-postgres` | 主栈未被动 | `codescalpel-postgres Up 7 hours (healthy)` 未重启 ✅ |

### 结论
切片 0 达成「让高层测试从『写了被 skip』变为『CI 真跑且 fail-closed 见红绿』」这一最高杠杆地基目标，且物理隔离纪律（tmpfs + 端口偏移 + 独立 project）经实测对主栈零影响。

---

## 切片 1 起（待续）
（testutil 去 localhost 默认 + 现有 integration/mvp_gate 接入 CI；testify+fixture loader）
