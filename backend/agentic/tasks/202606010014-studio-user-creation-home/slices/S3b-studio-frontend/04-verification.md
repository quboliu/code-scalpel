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

---

## 症状级验证（真实端点 + 真实浏览器，primary agent 执行）

隔离栈 server :8580（含 ②a /studio/assets）+ worktree `npm run dev` 前端 :3210 指向该后端 + puppeteer-core/chromium。验完即拆。

### ②a GET /studio/assets（curl，两真实用户）
- A 建 1 图(已发布)+1 文档，B 建 1 图 → A `/studio/assets` 见 12 条（自己的图+文档+admin seed 样例文档），**不含 builtin、不含 B 的**；B 只见自己的「B的图」。owner 隔离坐实。
- `type=diagram` 只回 diagram；`status=published` 只回 published；`q=文档` 命中「A的文档」。筛选/搜索全对。

### ②b /studio 前端页（puppeteer 注入 token → 渲染）
- `/studio` 未被重定向回登录（auth 生效），h1=「Studio」。
- 12 张卡片跨类型混排（图+文档），与后端数据一致。
- 筛选条 All/Diagrams/Documents + All/Draft/Published、搜索框、「+ New」按钮齐全。
- 卡片：kind 图标(文档/mermaid) + 类型徽标 + 状态徽标（"A的图" 绿色 Published 无未发布 pill；文档 Draft + amber「Unpublished changes」pill）+ 相对时间。
- **has_unpublished_changes 在 UI 正确体现**（刚发布的图无 pill；有草稿编辑的文档有 pill）。
- 截图 /tmp/studio-page.png 视觉干净、跟随设计系统。

结论：Studio 跨类型聚合（owner 隔离）+ 前端页渲染 **端到端通过**。隔离栈/dev/镜像已清，live 未受影响。

### 已知 / 留 S5
- 文档卡片点击暂跳 /workbench/doc（按 id 深链 TODO 留 S5）。
