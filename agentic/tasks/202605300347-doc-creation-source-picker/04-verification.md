# 04 部署与验证

## 文档信息

- Task ID: 202605300347-doc-creation-source-picker
- 需求标题: Doc Creation 跨项目来源选择闭环
- 日期: 2026-05-30
- 执行人: Codex
- 部署环境: 本地开发环境

## 1. 构建 / 编译检查

| 项目 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| Go 单测 | `/usr/local/go/bin/go test ./pkg/api/doccreation` | 通过 | 覆盖来源 helper、preview、旧 proposal fallback |
| 前端类型检查 | `./node_modules/.bin/tsc --noEmit --pretty false --project tsconfig.workbench-doc-check.json` | 通过 | 临时窄范围 tsconfig，完成后已删除 |

## 2. 单元测试

| 模块 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| Doc Creation Service | `/usr/local/go/bin/go test ./pkg/api/doccreation` | 通过 | 新增 sqlite 级 apply fallback 测试 |

## 3. 集成测试

| 场景 | 步骤 | 结果 | 备注 |
| --- | --- | --- | --- |
| UI + API | Puppeteer 登录、选择来源、生成 plan/proposal、接受 proposal、查 API | 通过 | 后端 `:18080`，前端 `:3004` |
| Plan 后改来源 | 先创建 0 来源 plan，再选择来源后生成建议 | 通过 | 验证生成前 PATCH active plan |
| 待同步提示 | plan 创建后修改来源，当前计划摘要提示 `来源待同步` | 通过 | 生成建议后同步为 `1 来源` |

## 4. 核心场景冒烟验证

| 场景 | 预期 | 实际结果 | 是否通过 |
| --- | --- | --- | --- |
| 来源选择 | 可选择项目 | 右栏 checkbox 可选 `zod (default sample)`，显示 `1 已选` | 通过 |
| Plan 入参 | plan 保存来源 ID | 创建时传入来源；后续改来源时生成前 PATCH plan | 通过 |
| Proposal 延续 | patch/evidence 含来源 | `patch_json.source_project_ids` 与 `evidence_refs` 均包含项目 ID | 通过 |
| Revision 延续 | apply 后 revision 含来源 | `revision.source_project_ids` 包含项目 ID | 通过 |

## 5. 部署步骤记录

- 启动后端：`SERVER_PORT=18080 DB_PORT=5433 /usr/local/go/bin/go run ./cmd/server`。
- 启动前端：`NEXT_PUBLIC_API_URL=http://localhost:18080 npm run dev -- --hostname 0.0.0.0 --port 3004`。
- 使用 Puppeteer 访问 `http://localhost:3004/workbench/doc` 做本地冒烟。

## 6. 实际验证结果

### 6.1 成功项

- Go 单测通过。
- 前端窄范围 TypeScript 检查通过。
- 浏览器冒烟通过：生成 proposal `dcc0fa7b-8c8b-43f8-9340-6df699e4ef03`，应用后 revision `e0417234-54cb-41d6-b902-f3018f2cff0d`，二者均包含来源项目 `ba927a56-422f-4b14-ac05-af72bc28f7f1`。
- 待同步提示冒烟通过：proposal `46892969-1e01-4839-8482-4536b7c58fb2` 持久化来源项目 `ba927a56-422f-4b14-ac05-af72bc28f7f1`。
- 截图证据：`/tmp/workbench-doc-source-picker.png`、`/tmp/workbench-doc-source-picker-sync.png`、`/tmp/workbench-doc-source-picker-pending-sync.png`。

### 6.2 失败项

- 初次使用 `gofmt` 失败：本机 PATH 没有 `gofmt`，改用 `/usr/local/go/bin/gofmt` 后通过。
- 初次新增 sqlite 集成测试失败：AutoMigrate 生成 `gen_random_uuid()` 默认表达式不兼容 sqlite，改用手写最小 schema 后通过。
- 初次“plan 后改来源”冒烟失败：`PATCH /plans/:id` 对空模板 ID 返回 400。已放宽 UpdatePlan DTO binding，由 service 的 `parseOptionalUUID` 处理空字符串与非法 UUID，重启后端后冒烟通过。

### 6.3 无法验证项

- 未接入真实 agent 代码检索与联网搜索，本任务只验证来源 ID 的 UI 选择、plan 同步、proposal/revision 元数据闭环。
- 项目列表目前取前 100 条，无分页/搜索；后续项目多时需独立增强。

## 7. 验证证据

- Go 单测输出：`ok github.com/quboliu/code-scalpel/backend/pkg/api/doccreation`。
- 前端类型检查：`tsc --noEmit` 无输出并返回 0。
- Puppeteer 冒烟输出确认：
  - project: `zod (default sample)` / `ba927a56-422f-4b14-ac05-af72bc28f7f1`
  - proposal: `dcc0fa7b-8c8b-43f8-9340-6df699e4ef03`
  - revision: `e0417234-54cb-41d6-b902-f3018f2cff0d`
  - `patch_source_project_ids` 与 `revision_source_project_ids` 均包含上述项目 ID。
- 待同步提示冒烟输出确认：
  - proposal: `46892969-1e01-4839-8482-4536b7c58fb2`
  - screenshot: `/tmp/workbench-doc-source-picker-pending-sync.png`

## 8. 验证结论

- 是否满足上线前最小验证要求: 是。
- 是否存在阻塞: 无。
