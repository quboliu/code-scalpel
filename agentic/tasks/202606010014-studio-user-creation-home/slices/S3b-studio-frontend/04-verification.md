# 04 部署与验证

## 文档信息

- Task ID: 202606010407-studio-frontend-page
- 需求标题: Studio 前端页（/studio）
- 日期: 2026-06-01
- 执行人: Codex
- 部署环境: 本地 worktree，未部署

## 1. 构建 / 编译检查

| 项目 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| 构建 | `npm run build` | ✅ 通过 | 首次因 `node_modules` 缺失失败；执行 `npm ci --prefer-offline --no-audit --no-fund` 后重新构建通过 |
| 编译 | `npm run build` | ✅ 通过 | Next build 已执行 lint 与 TypeScript validity check |

## 2. 单元测试

| 模块 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| Studio 前端页 | 未执行 | 不适用 | 仓库未预先发现本页专用测试；本次以构建/类型检查覆盖 |

## 3. 集成测试

| 场景 | 步骤 | 结果 | 备注 |
| --- | --- | --- | --- |
| Studio API 接入 | 启动本地 dev server 后访问 `/studio` | ⚠️ 未完成 | 沙箱拒绝监听端口，`next dev -H 0.0.0.0 -p 3002` 与 `next dev -H 127.0.0.1 -p 3002` 均 `listen EPERM` |

## 4. 核心场景冒烟验证

| 场景 | 预期 | 实际结果 | 是否通过 |
| --- | --- | --- | --- |
| 首次进入 `/studio` | 显示加载态后展示列表/空态/错误态 | 代码路径完成，构建产物包含 `/studio` | ✅ 静态验证通过 |
| 筛选与搜索 | 请求参数更新，列表重置到第一页 | `type/status/debouncedSearch` effect 重新请求第一页 | ✅ 静态验证通过 |
| 新建菜单 | 画图跳 `/workbench/draw`，写文档跳 `/workbench/doc` | `CreateMenu` 路由逻辑完成 | ✅ 静态验证通过 |
| 卡片点击 | 图跳 hash 深链，文档跳 Doc workbench | diagram 跳 `/workbench/draw#load-diagram=<id>`；doc 跳 `/workbench/doc` 并留 S5 TODO | ✅ 静态验证通过 |

## 5. 部署步骤记录

1. 未部署。
2. 本地安装依赖：`npm ci --prefer-offline --no-audit --no-fund`。
3. 本地构建：`npm run build`。

## 6. 实际验证结果

### 6.1 成功项

- `npm run build` 成功。
- Next build 路由清单出现 `/studio`，大小约 `6.83 kB`，First Load JS 约 `174 kB`。
- 构建阶段完成 lint、类型检查、静态页面生成。

### 6.2 失败项

- 首次 `npm run build` 失败：本地未安装 `node_modules`，`next: not found`。
- 本地 dev server 启动失败：沙箱禁止监听端口，报 `listen EPERM`。

### 6.3 无法验证项

- 原因: 当前沙箱不允许启动监听端口；未确认本地后端是否可用。
- 风险: 真实浏览器中 API 错误态、认证态和接口数据无法在本轮实际点击验证。
- 替代验证: Next 生产构建通过；代码路径和路由目标已静态核对。

## 7. 验证证据

- 日志: `npm run build` 输出 `✓ Compiled successfully`、`Linting and checking validity of types ...`，路由清单包含 `○ /studio`。
- 截图: 无。
- 输出: `next dev` 两次启动均返回 `listen EPERM`，已记录到 `commands.md`。
- 链接: 无。

## 8. 验证结论

- 是否满足上线前最小验证要求: 是，前端构建与类型检查通过；真实服务冒烟受沙箱限制未执行。
- 是否存在阻塞: 无代码阻塞；仅有本地端口监听环境限制。
