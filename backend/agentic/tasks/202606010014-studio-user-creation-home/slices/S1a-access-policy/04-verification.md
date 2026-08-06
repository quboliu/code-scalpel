# 04 验证记录

## 文档信息

- Task ID: 202606010203-diagramset-access-policy
- 需求标题: DiagramSet 统一访问控制与跨用户 IDOR 修复（S1a）
- 日期: 2026-06-01
- 负责人: Codex

## 1. 验证计划

- `go test ./pkg/api/diagramset/...`
- `go build ./...`

## 2. 实际验证结果

| 序号 | 验证项 | 命令 | 结果 |
| --- | --- | --- | --- |
| 1 | 红灯测试 | `GOCACHE=/tmp/code-scalpel-go-build-cache /usr/local/go/bin/go test ./pkg/api/diagramset/...` | 失败，新增测试调用 `Get/Update/Delete(userID, ...)`，旧 service 签名尚未支持，符合预期红灯 |
| 2 | DiagramSet 单测 | `GOCACHE=/tmp/code-scalpel-go-build-cache /usr/local/go/bin/go test ./pkg/api/diagramset/...` | 通过：`ok github.com/quboliu/code-scalpel/backend/pkg/api/diagramset 0.055s` |
| 3 | 全仓构建 | `GOCACHE=/tmp/code-scalpel-go-build-cache /usr/local/go/bin/go build ./...` | 通过，无输出 |
| 4 | diff 空白检查 | `git diff --check` | 通过，无输出 |

## 3. 环境说明

- 当前 shell 的 PATH 没有 `go`，直接执行 `go test ./pkg/api/diagramset/...` 失败：`/bin/bash: line 1: go: command not found`。
- 本机 Go 位于 `/usr/local/go/bin/go`。
- 默认 Go build cache 指向 home 下只读位置，直接执行 `/usr/local/go/bin/go test` 失败：`read-only file system`。
- 最终验证统一设置 `GOCACHE=/tmp/code-scalpel-go-build-cache`。

## 4. 未执行项

- 未执行 Docker / compose / live stack，符合本任务硬约束。
- 未做真实 HTTP 冒烟；本片验收以 service 回归测试和全仓 build 为准。

---

## 症状级验证（真实部署端点 + 两个真实用户，primary agent 执行）

不靠单测替代。隔离栈 `deployments/docker-compose.studio-verify.yml`（`studio-*` 容器名 / `.data-studio` 独立卷 / project `studio-verify` / server :8580），从 S1a worktree 构建 `code-scalpel-server:studio-s1a` 镜像，**与 live 栈完全隔离，验完即拆**。

用户 A=demo admin（登录），用户 B=经真实 `POST /auth/register` 注册。A 建一张私有 mermaid 图，B 走真实 HTTP 攻击路径：

| 断言 | 期望 | 实测 |
| --- | --- | --- |
| T1 B `GET /diagrams/{A图}` | 404 | **404** ✓（修复前为 200） |
| T2 B `PUT /diagrams/{A图}` | 404 | **404** ✓ |
| T3 B `DELETE /diagrams/{A图}` | 404 | **404** ✓ |
| T4 A `GET /diagrams/{自己}` | 200 | **200** ✓ |
| T5 B `GET /diagrams`（列表）含 A 私有图 | 否 | **False**（B 见 141 全 builtin）✓ |
| T6 A `GET /diagrams`（列表）含自己图 | 是 | **True**（A 见 142=141+1）✓ |
| T7 B `POST /diagrams/search` 命中 A 图次数 | 0 | **0** ✓（确认 Search 路径亦堵） |

结论：跨用户 读/改/删/列表/向量搜索 全部隔离；builtin 仍全员可见；owner 可见己有。**S1a 症状级闭环。** 隔离栈已拆、`.data-studio` 已清、live 栈未受影响。
