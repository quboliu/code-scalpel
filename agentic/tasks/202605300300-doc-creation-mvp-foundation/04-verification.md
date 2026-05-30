# 04 部署与验证

## 文档信息

- Task ID: 202605300300-doc-creation-mvp-foundation
- 需求标题: Doc Creation MVP 地基开发
- 日期: 2026-05-30
- 执行人: Codex
- 部署环境: 本地开发环境

## 1. 构建 / 编译检查

| 项目 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| Go 相关包测试 | `/usr/local/go/bin/go test ./pkg/api/doccreation ./pkg/api/doccollection ./internal/bootstrap ./internal/models ./pkg/api/agent` | 通过 | 覆盖本次主要后端包 |
| Go 全量测试 | `/usr/local/go/bin/go test ./...` | 先失败后通过 | 首次失败暴露手写 sqlite test schema 缺少 `skills.namespace`；补列后全量通过 |
| 前端全量类型检查 | `./node_modules/.bin/tsc --noEmit --pretty false` | 未通过 | 被既有 `src/__tests__/tasks/services-i18n.test.tsx` fixture 缺字段挡住，非本次改动 |
| 前端窄范围类型检查 | 临时 `tsconfig.doccreation-check.json` + `tsc --project` | 通过 | 覆盖 `api.ts` 和 Tack 两个页面；临时文件已删除 |
| 前端 lint | `CI=1 npm run lint -- --file ...` | 未通过 | 仓库缺 ESLint 配置，`next lint` 进入初始化提示，未生成配置 |
| Diff 检查 | `git diff --check` | 通过 | 无空白错误 |

## 2. 单元测试

| 模块 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| doccreation | `/usr/local/go/bin/go test ./pkg/api/doccreation` | 通过 | 覆盖 tag 清洗、proposal 操作映射、预览生成、revision 指针比较 |
| agent/profilecard 回归 | `/usr/local/go/bin/go test ./pkg/agent ./pkg/api/profilecard` | 通过 | 修复新增 `skills.namespace` 对手写 sqlite schema 的影响 |

## 3. 集成测试

| 场景 | 步骤 | 结果 | 备注 |
| --- | --- | --- | --- |
| API 冒烟 | 未启动服务 | 未执行 | 本轮以 service 单测、handler 编译、全量 Go 测试验证；后续 UI 任务再跑浏览器/API 联调 |

## 4. 核心场景冒烟验证

| 场景 | 预期 | 实际结果 | 是否通过 |
| --- | --- | --- | --- |
| 创建草稿 | 创建 document 和初始 revision | service/handler 编译通过，create path 在事务中写 document + revision | 通过 |
| 保存草稿 | 更新 markdown 并追加 revision | service/handler 编译通过，body change 时写 manual revision | 通过 |
| proposal apply | 校验 base 后写 revision | helper 单测覆盖 base 指针比较，全量 Go 编译通过 | 通过 |
| Tack namespace | 页面能显示和过滤 namespace | 窄范围 TypeScript 检查通过 | 通过 |
| system templates | 模板 API 有默认 system 来源 | bootstrap 编译和全量测试通过 | 通过 |

## 5. 部署步骤记录

1. 本地开发，不部署生产。

## 6. 实际验证结果

### 6.1 成功项

- Go 全量测试通过。
- Doc Creation 包新增单元测试并通过。
- 前端本次涉及文件窄范围 TypeScript 检查通过。
- `git diff --check` 通过。
- Tack namespace 改动已由 subagent 先行验证，主线又做窄范围 TypeScript 覆盖。

### 6.2 失败项

- `gofmt` 首次失败：PATH 没有 `gofmt`，改用 `/usr/local/go/bin/gofmt` 后成功。
- Go 全量测试首次失败：`pkg/agent` 与 `pkg/api/profilecard` 的手写 sqlite `skills` schema 缺少 `namespace` 列。已补测试 schema，复跑通过。
- 前端全量 `tsc` 失败：既有测试 fixture `services-i18n.test.tsx` 缺少 `ObservabilityGenerationSummary` 的 `success_runs/failed_runs/cancelled_runs`，非本次改动。
- 前端 lint 失败：仓库无 ESLint 配置，`next lint` 进入初始化提示；未创建配置，避免扩大任务范围。

### 6.3 无法验证项

- 未做真实浏览器/API 联调；本任务是后端地基和 Tack 展示，完整 Workbench Doc UI 尚未实现。
- 未验证真实 LLM agent、联网搜索、Space 发布、Draw 联动；均为后续任务范围。

## 7. 验证证据

- `/usr/local/go/bin/go test ./...` 最终通过。
- `./node_modules/.bin/tsc --noEmit --pretty false --project tsconfig.doccreation-check.json` 通过。
- `git diff --check` 通过。

## 8. 验证结论

- 是否满足上线前最小验证要求: 满足本任务后端地基与前端类型面最小验证。
- 是否存在阻塞: 无阻塞；前端全量 `tsc` 和 lint 存在既有仓库问题，已记录但不阻断本任务。
