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

## 切片 2（doc 表面，worktree agent-a7db81cf74a4d7c35）

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| C1 | Explore（只读） | 摸 DocAiRail / DocContextTray / useDocCreationChat / doccreation 后端 / drawchat resolver 现状 | 成功，确认三类上下文与三 kind 1:1、doc agent 是 freeform 只认 goal |
| C2 | 写 references.go（doc-local resolver）+ dto.go References/Command 字段 + service.go CreatePlan 接线 | 后端水合 | 成功 |
| C3 | `go build ./pkg/api/doccreation/...` + `go build ./...` | 后端编译 | BUILD_OK |
| C4 | 写 references_test.go + `go test -run 'TestMergeReferencesIntoPlanReq\|TestBuildGoalWithCommandPrompt' -v` | 新 resolver 单测 | PASS（6 子用例全绿） |
| C5 | `go test ./pkg/api/doccreation/...` | 全包 | 仍 26 FAIL（与 base 一致，0 新增）；新测 PASS |
| C6 | 移文件 + `git stash` 比对 HEAD | 证实 26 失败为 base 既有（sqlite fixture 缺 source_space_item_id/forked_from_diagram_set_id 列） | 确认，非本切片引入 |
| C7 | `go test ./pkg/api/drawchat/...` | 确认 slice-1 drawchat 未回归 | ok（未碰其代码） |
| C8 | 写 docRegistry.tsx + 改 DocAiRail（接 Composer）/ useDocCreationChat（references[]+command）/ DocWorkbenchShell（透传 command）/ api.ts（createPlan 加字段）/ i18n（cmd.clear en+zh） | 前端接入 | 成功 |
| C9 | `npm ci`（web/app，worktree 无 node_modules） | 装依赖以 type-check/build | 成功，345 包 |
| C10 | `npx tsc --noEmit`（web/app） | 前端 type-check | EXIT=0（先报 references kind 收窄不兼容，把 api 类型放宽到全 kind 并集后通过） |
| C11 | `npm run build`（web/app） | Next.js 生产构建 + ESLint + 类型校验 | Compiled successfully，含 /workbench/doc 全路由 |

## 切片 4（code-agent surface，worktree-agent-ac04229d4b2d7e8b6）

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| C1 | `go build ./pkg/agent/... ./pkg/api/agent/...` | 后端 resolver + 引擎 + handler 编译 | 通过 |
| C2 | `go build ./...` | 全模块编译（确认 orchestrator 等其它 RunAsk 调用方不破） | 通过 |
| C3 | `go test ./pkg/agent/...`（新增 references_test.go：clip/owner-drop/codeset-handle/diagram-inline/skill-prompt/composeAskQuery） | resolver + arm-the-turn 单测 | 全部通过 |
| C4 | `go test ./pkg/agent/... ./pkg/api/agent/...` | 触及包回归 | 全部通过 |
| C5 | `go vet ./pkg/agent/ ./pkg/api/agent/` | 静态检查 | 无告警 |
| C6 | `ln -s feat/ui-premium/.../node_modules web/app/node_modules && tsc --noEmit && rm` | 前端类型检查（本 worktree 无 node_modules，临时借 ui-premium 的只读 link，查完即删，不改 ui-premium） | EXIT=0，0 error |

## 切片 3（Cody 全局总 agent，worktree-agent-a05d46cbf9ed17683）

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| C1 | `go build ./pkg/agent/... ./pkg/api/advisor/...` | Cody 后端：RunAdvisorChatWithContext + AdvisorEngine + advisor handler 编译 | 通过 |
| C2 | `go build ./...` | 全模块编译（确认 RunAdvisorChat 委托无破坏其它调用方） | 通过 |
| C3 | `go test ./pkg/agent/... ./pkg/api/advisor/...` | 触及包回归（含 TestListSkillsFiltered，确认 §A.4 / slice-4 无回归） | 全部通过 |
| C4 | `npm ci`（web/app；本 worktree 无 node_modules，按约束不 symlink 他 worktree） | 安装前端依赖 | 成功（345 包） |
| C5 | `npx tsc --noEmit`（web/app） | 前端类型检查 | 0 error |
| C6 | `npm run build`（web/app） | Next.js 生产构建 | ✓ Compiled successfully |

### 切片 5（`/` 命令分组 + 页相关排序）

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| D1 | `npm ci`（web/app；本 worktree 无 node_modules，按约束不 symlink 他 worktree） | 安装前端依赖 | 成功（345 包） |
| D2 | `npx tsc --noEmit`（web/app） | 前端类型检查 | 0 error |
| D3 | `npm run build`（web/app） | Next.js 生产构建 | ✓ Compiled successfully（exit 0） |

## 切片 5（共享 Composer 遗留增强，纯前端）

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 5.1 | `grep ReferenceKindConfig\|ComposerRegistry` | 定位四表面 registry | 命中 codeRegistry/docRegistry/codyRegistry/drawRegistry |
| 5.2 | `grep -niE "catalogEntities\|files/tree\|search_entit"` src/lib/api.ts | 调研 symbol/file 候选源 | 命中 `graph/catalog?type=&search=` + `files/tree`，端点齐全 |
| 5.3 | `npm ci`（web/app，worktree 独立） | 装依赖（未 symlink） | 成功，345 包 |
| 5.4 | `npx tsc --noEmit` | type-check | 首跑 2 错（ReferenceKind 扩展引发）→ 修后 EXIT 0 |
| 5.5 | `npm run build` | Next 生产构建 + ESLint | EXIT 0，变更文件 0 warning |
| 5.6 | `git status --short` | 确认改动范围 | 仅 web/ + 03-design.md，无 Go 后端 |
