# 04 部署与验证

## 文档信息

- Task ID: 202606010548-studio-s5-publish-entrypoints
- 需求标题: Studio S5 入口深链与编辑器内公共发布
- 日期: 2026-06-01
- 执行人: Codex
- 部署环境: 本地 worktree，`web/app`

## 1. 构建 / 编译检查

| 项目 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| 构建 | `npm run build` | 通过 | 在 `web/app` 执行；Next 编译、lint/type check、页面生成均完成 |
| 空白检查 | `git diff --check` | 通过 | 无 trailing whitespace 或 patch 格式问题 |

## 2. 单元测试

| 模块 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| 本次未新增独立单测 | 不适用 | 不适用 | 以 build 中的 type check + lint 作为最小验证 |

## 3. 集成测试

| 场景 | 步骤 | 结果 | 备注 |
| --- | --- | --- | --- |
| Studio doc 深链 | 检查 doc 分支跳转 URL | 通过 | doc 分支跳 `/workbench/doc?doc=<id>` |
| Doc 公共发布 | 检查 publish / unpublish 接线 | 通过 | `api.documents.get/publish/unpublish` 接入，409 有专门文案 |
| Draw 公共发布 | 检查 latest_version_no 与 409 分支 | 通过 | 发布前 `GET /diagrams/:id` 读取 `latest_version_no`，409 重取重试一次 |

## 4. 核心场景冒烟验证

| 场景 | 预期 | 实际结果 | 是否通过 |
| --- | --- | --- | --- |
| `/workbench/doc?doc=<id>` | 优先加载指定文档 | 页面使用 `useSearchParams` 读取 `doc` 并优先 `loadDoc(targetId)` | 通过 |
| Doc Export to Space | 原对话框仍打开，文案已改名 | `onExportToSpace` 打开原 `DocPublishDialog`；i18n 改为 Export to Space / 导出到项目 | 通过 |
| Doc Publish / Unpublish | 发布态和未发布改动提示可更新 | 详情读取 `published_revision_id` / `has_unpublished_changes`，操作后用返回值更新 | 通过 |
| Draw Publish / Unpublish | active 图可发布、下架，发布带 expected_version_no | activeId 存在时渲染控件；发布前保存并读取 latest_version_no | 通过 |

## 5. 部署步骤记录

1. 不部署；仅本地前端构建验证。

## 6. 实际验证结果

### 6.1 成功项

- `npm run build` 通过。
- `git diff --check` 通过。
- Studio doc 深链、Doc 公共发布、Draw 公共发布、Export to Space 改名均已完成静态验证。

### 6.2 失败项

- 无。

### 6.3 无法验证项（primary）

- 原因: 当前任务只要求本地 build，未连接真实后端账号做浏览器级 publish / unpublish 冒烟。
- 风险: 如果后端 publish / unpublish 返回 shape 与契约存在额外包裹，运行时状态更新可能需补兼容。
- 替代验证: TypeScript 类型、API 路径、expected_version_no 控制流与 409 分支静态检查。

## 7. 验证证据

- `npm run build`: `Compiled successfully`，`Generating static pages (32/32)`，最终列出 `/workbench/doc` 与 `/workbench/draw` 路由。
- `git diff --check`: 无输出，退出码 0。

## 8. 验证结论

- 是否满足上线前最小验证要求: 是。
- 是否存在阻塞: 当前无。
