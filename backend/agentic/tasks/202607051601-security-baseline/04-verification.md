# 04 部署与验证

- **task-id**：202607051601-security-baseline

## 单元与构建（worktree，全部实测）

| 项 | 结果 |
| --- | --- |
| `go build ./...` + `go vet`（config/middleware/worker） | 通过 |
| `go test ./internal/config/... ./pkg/api/middleware/... ./pkg/worker/...`（全量，非过滤） | 3 包全绿 |
| config 校验矩阵 | 11 用例（弱字面量×3类 secret / dev 空值生成 / prod 空/短/通配 CORS / 强配置放行） |
| CORS 矩阵 | 7 用例（默认放行 / 白名单侧与来访侧双向规范化 / 未列拒绝 / null origin 拒绝 / `*` 静态输出 / preflight 204） |
| zip 矩阵 | 9 用例（正常 / 文件数 / 声明大小 / 撒谎头三态 / 压缩比 / zip-slip / 总量+半成品清理 / Zip64 溢出 / setuid 剥离） |

## 真实二进制拒启验证（症状级，四用例实测）

1. dev + 弱默认字面量 → exit 1，`JWT_SECRET uses a known weak default literal`；
2. production + 空 → exit 1，`JWT_SECRET is required`；
3. production + 短 → exit 1，`must be at least 32 bytes`；
4. dev + 空 → WARN「generated a temporary random secret」后正常进入 DB 连接阶段。

## 独立安全二审（opus subagent，攻击者视角 + 运行产物）

- **结论**：无可直接利用的高危绕过或功能回归；「需修复后合入」唯一必办项 = A1；
- **A1（中）**：默认 compose 硬编码 development，生产硬门休眠且无启用指引 → **已修**：reverse-proxy README「上线前检查」首条 + `.env.example` 头部显式要求 `ENVIRONMENT=production`；
- **C2（低）**：Zip64 声明值溢出 int64 绕过声明预筛 → **已修**（`math.MaxInt64` 守卫 + 回归测试）；
- **C3（低）**：解压保留攻击者可控 setuid/setgid/sticky 位 → **已修**（`Perm()&0o777` + 回归测试）；
- CORS 全部边角（null origin / 大小写 / trailing-dot / 默认端口 / scheme）确认 fail-closed；zip symlink/嵌套/重名/目录条目确认无绕过；三态语义被 Go zip reader 行为（声明边界截停 ErrFormat）运行证实；
- **接受不修（记录在案）**：A2 `ENVIRONMENT=test` 旁路（隔离测试栈设计内用法，README 已警示生产模板禁用）；B1 worker/mcp 在 prod 下被迫要求未使用的 JWT_SECRET（保守方向，角色拆分留给后续授权任务）；B2 dev 多副本随机 secret 不互通（文档提示即可）。

## 部署与症状级验证（主栈）

- 合入 feat/studio-nodes 后 `docker compose up -d --build server worker`；
- `/health` 200；
- CORS 双 origin curl 实测（白名单内返回正确 `Access-Control-Allow-Origin`，白名单外无 CORS 头）；
- 结果见 05-delivery 终态记录。
