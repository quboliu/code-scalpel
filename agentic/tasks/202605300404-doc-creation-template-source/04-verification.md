# 04 部署与验证

## 文档信息

- Task ID: 202605300404-doc-creation-template-source
- 需求标题: Doc Creation 模板来源闭环
- 日期: 2026-05-30
- 执行人: Codex
- 部署环境: 本地开发环境

## 1. 构建 / 编译检查

| 项目 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| Go 单测 | `/usr/local/go/bin/go test ./pkg/api/doccreation` | 通过 | 覆盖 Doc Creation 模板来源逻辑 |
| Go API 包测试 | `/usr/local/go/bin/go test ./pkg/api/...` | 通过 | 扩大到 `pkg/api` 下所有包 |
| 前端类型检查 | `./node_modules/.bin/tsc --noEmit --pretty false --project tsconfig.workbench-doc-check.json` | 通过 | 只纳入 `/workbench/doc` 页面与 API 类型，避开仓库既有测试类型问题 |
| Diff 检查 | `git diff --check` | 通过 | 无 whitespace error |

## 2. 单元测试

| 模块 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| Doc Creation Service | `/usr/local/go/bin/go test ./pkg/api/doccreation` | 通过 | 覆盖模板 preview、`diagram_set_ids` 解析、evidence refs、apply fallback 到 plan |

## 3. 集成测试

| 场景 | 步骤 | 结果 | 备注 |
| --- | --- | --- | --- |
| UI + API | 启动 `SERVER_PORT=18080 DB_PORT=5433 go run ./cmd/server` 与 `NEXT_PUBLIC_API_URL=http://localhost:18080 npm run dev -- --hostname 0.0.0.0 --port 3004`，用 Puppeteer 登录 `/workbench/doc`，选择项目来源、文档模板、图表模板，创建 plan，切换图表模板触发待同步，生成并接受 proposal | 通过 | 浏览器截图 `/tmp/workbench-doc-template-source.png` |

## 4. 核心场景冒烟验证

| 场景 | 预期 | 实际结果 | 是否通过 |
| --- | --- | --- | --- |
| 文档模板 preview | preview 使用模板结构 | 生成结果使用 `项目导读文档` 模板正文，包含 `## 一句话定位`、`## 模块地图` 等章节，并附加生成上下文和来源范围 | 通过 |
| 图表模板选择 | 可选择 diagram set | 右栏可选择图表模板；创建 plan 后从 `基础流程（D2）` 切到 `基础有向图`，页面显示 `模板待同步` | 通过 |
| Proposal 延续 | patch/evidence 含模板来源 | proposal `patch_json` 含 `document_template_version_id`、`document_template_slug`、`diagram_set_ids`、`diagram_usages`；`evidence_refs` 含 `document_template` 与 `diagram_set` | 通过 |
| Revision 延续 | apply 后 revision 含模板和 diagram usages | apply 后 revision `document_template_version_id` 等于所选模板版本，`diagram_usages[0].diagram_set_id` 等于同步后的图表模板 ID | 通过 |

## 5. 部署步骤记录

1. 本地启动后端：`SERVER_PORT=18080 DB_PORT=5433 /usr/local/go/bin/go run ./cmd/server`。
2. 本地启动前端：`NEXT_PUBLIC_API_URL=http://localhost:18080 npm run dev -- --hostname 0.0.0.0 --port 3004`。
3. 使用 Puppeteer 访问 `http://localhost:3004/workbench/doc` 完整执行 UI 流程。
4. 验证结束后已停止本地前后端进程。

## 6. 实际验证结果

### 6.1 成功项

- `go test ./pkg/api/doccreation` 通过。
- `go test ./pkg/api/...` 通过。
- `/workbench/doc` 窄范围 TypeScript 检查通过。
- 浏览器级 UI + API 冒烟通过。
- `git diff --check` 通过。

### 6.2 失败项

- 第一次 Puppeteer 脚本等待超时；后续用分段日志定位为脚本输入未触发 React state，不是产品代码问题。
- 第二次 Puppeteer 脚本误选页面第一个 `select`，实际选中了草稿选择器而非模板选择器；改为按 option value 精准定位模板 `select` 后通过。

### 6.3 无法验证项

- 未执行全量前端 `npm run lint`，因为仓库当前 `next lint` 会进入 ESLint 初始化交互，不适合非交互验证。本轮用窄范围 `tsc` 与浏览器冒烟覆盖改动面。

## 7. 验证证据

- Puppeteer 成功结果：
  - document: `148712c2-a9e2-4230-a453-023f974afcff`
  - plan: `cfdfc30f-ceb2-402e-bb0b-ba4d0c33270a`
  - proposal: `f21d2cf0-2799-4a01-ba50-ab7738a9d957`
  - revision: `c689b6bf-947c-4bba-8aba-96583232b364`
  - 文档模板: `项目导读文档`
  - 初始图表模板: `基础流程（D2）`
  - 同步后图表模板: `基础有向图`
  - 截图: `/tmp/workbench-doc-template-source.png`
- 服务端日志显示 revision insert 时写入：
  - `document_template_version_id = bbe34314-75e3-403c-ae85-bf9a329c2292`
  - `diagram_usages = [{"diagram_set_id":"f0b676f0-ddcc-4c2e-a99d-1acce19b7a9d","role":"template_reference"}]`

## 8. 验证结论

- 是否满足上线前最小验证要求: 是。
- 是否存在阻塞: 无。
