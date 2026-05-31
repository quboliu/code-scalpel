# 04 部署与验证

## 文档信息

- Task ID: 202605300323-workbench-doc-ui-mvp
- 需求标题: Workbench Doc 创作模式 UI MVP
- 日期: 2026-05-30
- 执行人: Codex
- 部署环境: 本地开发环境

## 1. 构建 / 编译检查

| 项目 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| 前端类型检查 | `./node_modules/.bin/tsc --noEmit --pretty false --project tsconfig.workbench-doc-check.json` | 通过 | 窄范围覆盖本次 UI 文件 |
| Go 回归 | 未执行 | 不适用 | 本任务只改前端单页与任务文档；后端回归已在上一地基任务执行 |
| 前端 lint | `CI=1 npm run lint -- --file src/app/(dashboard)/workbench/doc/page.tsx` | 未通过 | 仓库缺 ESLint 配置，`next lint` 进入初始化提示，非本次代码错误 |

## 2. 单元测试

| 模块 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| UI | Puppeteer 浏览器烟测 | 通过 | 覆盖登录后访问、布局、live preview、proposal、apply 状态 |

## 3. 集成测试

| 场景 | 步骤 | 结果 | 备注 |
| --- | --- | --- | --- |
| 页面冒烟 | `http://localhost:3004/workbench/doc` + `NEXT_PUBLIC_API_URL=http://localhost:18080` | 通过 | 左栏 trace、中央 live、右栏创作输入均可见，无横向溢出 |
| 旧后端识别 | `http://localhost:3002/workbench/doc` 指向 Docker 旧后端 `8080` | 预期失败 | `/doc-creation/*` 返回 404，说明旧容器尚未运行本分支后端 |

## 4. 核心场景冒烟验证

| 场景 | 预期 | 实际结果 | 是否通过 |
| --- | --- | --- | --- |
| 新建草稿 | 页面选中新文档 | 点击“新建”后进入 Markdown / Live 预览工作区 | 通过 |
| live 编辑 | 编辑区和预览同步 | Monaco model 更新后 Live 预览同步展示正文；proposal 存在时继续编辑会恢复 live preview | 通过 |
| 生成 proposal | 左侧出现 proposal preview 操作 | 生成计划、生成建议后，左侧建议出现“预览 / 接受 / 拒绝” | 通过 |
| apply | 状态刷新 | 点击接受后 API 返回 `status=applied`，revision 列表出现 `agent_suggestion` | 通过 |
| reject | 状态刷新 | 点击拒绝后页面显示 `已拒绝` | 通过 |
| 刷新恢复 trace | 从 proposal/revision 恢复过程状态 | 刷新后左栏显示“已写入”，并展示已接受 proposal 与 agent revision | 通过 |

## 5. 部署步骤记录

1. 启动本分支后端：`SERVER_PORT=18080 DB_PORT=5433 go run ./cmd/server`。
2. 启动本分支前端：`NEXT_PUBLIC_API_URL=http://localhost:18080 npm run dev -- --hostname 0.0.0.0 --port 3004`。
3. 浏览器访问 `http://localhost:3004/workbench/doc`。

## 6. 实际验证结果

### 6.1 成功项

- 窄范围 TypeScript 检查通过。
- 浏览器烟测通过：三栏布局正确，无横向溢出。
- 真实 `/doc-creation` API 烟测通过：新建文档、生成计划、生成 proposal、接受 proposal、拒绝 proposal、revision 写入。
- 刷新后过程状态恢复通过：左栏从历史 proposal/revision 显示“已写入”。

### 6.2 失败项

- `next lint` 因仓库缺 ESLint 配置进入初始化提示，无法作为本任务验证。
- 首次启动本分支后端使用默认 `DB_PORT=5432` 失败；本地 Docker Postgres 暴露端口为 `5433`，改用 `DB_PORT=5433` 后通过。
- 早期 Puppeteer 脚本分别因登录响应 body 重复读取、Monaco 尚未 ready 时键盘输入聚焦失败而失败；后续改用 `puppeteer-core` + `/usr/bin/chromium` + Monaco model 更新完成症状级验证。

### 6.3 无法验证项

- 未执行全量前端 `tsc`；上一任务已确认全量检查受既有 `services-i18n.test.tsx` fixture 类型缺口阻塞。
- 未执行完整 Go 回归；本轮未修改 Go 代码。

## 7. 验证证据

- 截图：`/tmp/workbench-doc-ui-flow.png`，展示左 trace、中 live、右创作输入，proposal 生成后继续编辑仍保持 live preview。
- 截图：`/tmp/workbench-doc-applied-trace.png`，展示刷新后从 applied proposal / agent revision 恢复“已写入”过程状态。
- API 证据：`GET /doc-creation/documents/:id/proposals` 返回 `status=applied`；`GET /doc-creation/documents/:id/revisions` 返回 `change_kind=agent_suggestion`。

## 8. 验证结论

- 是否满足上线前最小验证要求: 满足本任务 UI MVP 的最小验证要求。
- 是否存在阻塞: 无。`next lint` 和全量前端 `tsc` 的阻塞均为仓库既有问题。
