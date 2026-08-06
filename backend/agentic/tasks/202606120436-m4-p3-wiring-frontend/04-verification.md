# 04 部署与验证

## 文档信息

- Task ID: 202606120436-m4-p3-wiring-frontend
- 需求标题: Code Scalpel M4 P3 接线与前端收官
- 日期: 2026-06-12
- 执行人: Codex
- 部署环境: 本地 workspace；未运行 docker/git；GOCACHE=/tmp/codex-gocache

## 1. 构建 / 编译检查

| 项目 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| Go 构建 | `GOCACHE=/tmp/codex-gocache go build ./...` | 通过 | 无输出 |
| 前端类型检查 | `npx tsc --noEmit` | 通过 | 修复后重跑通过 |
| 前端生产构建 | `npm run build` | 通过 | Next build 成功；剩余 warnings 为既有页面 lint warnings |

## 2. 单元测试

| 模块 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| 后端定向 | `GOCACHE=/tmp/codex-gocache go test ./pkg/artifact ./pkg/routine/handlers ./pkg/api/agent` | 通过 | 覆盖结论记忆、handler、memory API |
| Go 全量 | `GOCACHE=/tmp/codex-gocache go test ./...` | 通过 | 全仓库测试通过 |
| 禁止 t.Skip | `rg -n "t\\.Skip|Skip\\(" ...新增测试文件` | 通过 | 无匹配 |

## 3. 集成测试

| 场景 | 步骤 | 结果 | 备注 |
| --- | --- | --- | --- |
| Memory API | Gin handler 测 list/promote/delete | 通过 | SQLite store 验证 source 升格与删除 |
| Routine handler | SQLite mock 表测 lexicon_refresh / health_digest | 通过 | lexicon 重派生成 job；健康摘要含三类计数 |
| Artifact conclusion | SQLite mock 表测四轨成功写记忆 | 通过 | 第二次写入不重复 |

## 4. 核心场景冒烟验证

| 场景 | 预期 | 实际结果 | 是否通过 |
| --- | --- | --- | --- |
| 前端生产构建 | `/tack/memory`、`/tack/hooks` 进入 Next build route 表 | 实际 route 生成成功 | 通过 |
| 本地浏览器症状验证 | 尝试启动 `next start -p 3000` | 沙箱禁止监听端口，`listen EPERM` | 否 |

## 5. 部署步骤记录

1. 未执行部署。
2. 未运行 docker。
3. 未运行 git。

## 6. 实际验证结果

### 6.1 成功项

- 后端定向测试、Go 全量构建、Go 全量测试、前端 tsc、前端 build。
- 新增 `/tack/hooks` 和 `/tack/memory` 均进入 build route 表。

### 6.2 失败项

- 本地 Next 服务启动失败，原因是执行环境禁止监听 socket。

### 6.3 无法验证项

- 原因: 沙箱对 socket/netlink/listen 操作返回 `EPERM`，无法启动本地服务。
- 风险: 未取得真实浏览器截图与 DOM 几何证据。
- 替代验证: Next production build 完整生成页面；API/handler/结论写入均有单测；未声称完成浏览器症状级验证。

## 7. 验证证据

- 日志: `go build ./...`、`go test ./...`、`npx tsc --noEmit`、`npm run build` 均通过。
- 截图: 无；本地服务无法监听端口。
- 输出: Next build route 表包含 `/tack/hooks` 与 `/tack/memory`。
- 链接: 无。

## 8. 验证结论

- 是否满足上线前最小验证要求: 构建与测试层满足；浏览器症状级验证受沙箱限制未完成。
- 是否存在阻塞: 代码交付无阻塞；如上线前要求截图/DOM 证据，需要在允许监听或已部署环境补跑 frontend-verify。
