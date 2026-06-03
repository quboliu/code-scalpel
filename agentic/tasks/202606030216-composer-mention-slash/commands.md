# commands

task: 202606030216-composer-mention-slash

> 全程 worktree subagent 未碰 docker / live stack（固定 container_name + 相对 bind mount 会把主 DB 卷重指到空 worktree 目录抹数据）；验证只用 type-check / `go build` / `go test`。live 部署与验证由主控在主仓库执行。

## 主控（设计 + 编排 + 集成）

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | Explore agent（只读 recon） | 摸前后端 composer/资源/skill 现状签名 | 成功，产出 02 与契约依据 |
| 2 | `date` / `git status` | 取 task-id 时间戳 + 工作区状态 | 202606030216，main 干净 |
| 3 | `mkdir` task 目录 + 写 01-03 + 冻结契约 | 设计阶段 | 成功 |
| 4 | `git commit`（CONTEXT/ADR0015/01-03） | 冻结契约后再 fan-out | commit e443507 |
| 5 | Agent×2（worktree 后台并行） | Track A 前端 / Track B 后端 | 均完成 |
| 6 | seam review（dto.go / references.go / 路由碰撞 / owner 校验） | 把关契约一致性与安全 | 通过：JSON key/kind 枚举一致，`GET /documents` 无路由碰撞，owner 严校成立 |
| 7 | `git merge --no-ff` A、B → main | 集成 | A 净合（4b51283）；B 仅 commands.md add/add 冲突，已解决 |
| 8 | `docker compose build server frontend && up -d --no-deps server frontend`（主仓库 deployments/） | 前后端部署到 live（postgres 等不动） | exit 0；server Up(healthy)，无 AutoMigrate lock |
| 9 | curl 5 端点（带 token） | 后端 smoke | 全 200，JSON key 匹配前端 fetcher |
| 10 | `frontend-verify` skill（verify_composer/at/chip2.cjs） | live 验 draw @// + 选中落 chip | @图分组候选→选中清文本+托盘 chip；/ 出内置+live skill；console error 0 |

## Track A（前端 worktree）

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| A1 | `git merge e443507`（worktree） | worktree base 缺设计文档，merge 仅含 docs 的 e443507 取契约 | 成功，无冲突 |
| A2 | `npm install --no-audit --no-fund`（web/app） | worktree 无 node_modules | 成功，1323 包 |
| A3 | `npx tsc --noEmit`（web/app） | 前端 type-check | EXIT=0 |
| A4 | `npm run build`（web/app） | Next.js 生产构建 + ESLint | EXIT=0，含 /workbench/draw 全路由 |

## Track B（后端 worktree）

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| B1 | `go build ./...` | 全模块编译 | 通过 |
| B2 | `go test`（drawchat / drawtools / project / diagramparadigm / doccollection / agent） | resolver/budget/owner/command-skill/skill-filter 单测 | 全部通过 |
| B3 | `go test ./pkg/api/doccreation/...` | 候选端点改动包 | 26 FAIL；`git stash` 比对确认 base 同为 26，**0 新增失败**（既有 sqlite fixture 缺列） |
| B4 | `go vet` / `gofmt -l` | 静态检查 + 格式 | 无告警，干净 |

## 切片 4（code-agent surface，worktree-agent-ac04229d4b2d7e8b6）

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| C1 | `go build ./pkg/agent/... ./pkg/api/agent/...` | 后端 resolver + 引擎 + handler 编译 | 通过 |
| C2 | `go build ./...` | 全模块编译（确认 orchestrator 等其它 RunAsk 调用方不破） | 通过 |
| C3 | `go test ./pkg/agent/...`（新增 references_test.go：clip/owner-drop/codeset-handle/diagram-inline/skill-prompt/composeAskQuery） | resolver + arm-the-turn 单测 | 全部通过 |
| C4 | `go test ./pkg/agent/... ./pkg/api/agent/...` | 触及包回归 | 全部通过 |
| C5 | `go vet ./pkg/agent/ ./pkg/api/agent/` | 静态检查 | 无告警 |
| C6 | `ln -s feat/ui-premium/.../node_modules web/app/node_modules && tsc --noEmit && rm` | 前端类型检查（本 worktree 无 node_modules，临时借 ui-premium 的只读 link，查完即删，不改 ui-premium） | EXIT=0，0 error |
