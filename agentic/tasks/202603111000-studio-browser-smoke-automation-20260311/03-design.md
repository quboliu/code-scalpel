# 202603111000-studio-browser-smoke-automation-20260311 方案设计

## 设计目标

- 用最小依赖提供可重复执行的浏览器 smoke
- 让脚本尽量自包含，不要求用户先手工起 CDP 浏览器
- 保留结构化输出和本地证据文件

## 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 引入 Playwright/Cypress | 生态成熟，断言能力强 | 引入依赖和配置成本高 | 否 |
| B | 使用 Node 内建能力 + Chromium DevTools 协议脚本 | 无需新增依赖，和当前环境匹配 | 需要自行封装少量 CDP 逻辑 | 是 |

## 最终方案

### 3.1 方案说明

- 新增顶层脚本 `scripts/studio-browser-smoke.mjs`
- 脚本负责：
  - 启动 Chromium headless
  - 通过 CDP 建立页面会话
  - 执行登录动作
  - 验证已登录深链接直达 Studio
  - 验证未登录访问深链接会被重定向到登录页
  - 保存 HTML 与 JSON 结果到 `.tmp/studio-smoke`
- 在 `web/app/package.json` 中新增 `smoke:studio` 命令

### 3.2 选择理由

- 当前环境已有系统 Chromium 与 Node 22 内建 `fetch` / `WebSocket`
- 不需要引入新依赖即可完成浏览器级验证
- 能快速沉淀为团队可重复执行的回归脚本

## 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码 | `scripts/studio-browser-smoke.mjs` | 新增 Studio 浏览器 smoke 脚本 |
| 配置 | `web/app/package.json` | 新增 `smoke:studio` 命令 |
| 文档 | 本次 change 文档 | 记录设计、验证与闭环 |

## 接口 / 数据结构 / 配置变更

### 5.1 接口变更

- 路径: 无
- 请求: 无
- 响应: 无
- 兼容性: 不涉及接口协议变更

### 5.2 数据结构变更

- 无

### 5.3 配置变更

- 新增脚本执行入口，不改线上配置

## 兼容性影响

- 向后兼容: 是
- 前端兼容: 是
- 数据兼容: 是
- 部署兼容: 是

## 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| Chromium 路径不一致 | 脚本无法启动浏览器 | 提供环境变量覆盖与多路径探测 | 启动阶段错误输出 |
| 页面文案中英文差异 | 断言误报失败 | 兼容中英文关键词检查 | 结果 JSON 中保留原始文本摘要 |
| 服务未启动 | smoke 失败 | 脚本开头探测页面可达性 | 首屏健康检查 |

## 回滚方案

### 8.1 回滚条件

- 脚本不可用或引入误导性结果

### 8.2 回滚步骤

1. 删除 `scripts/studio-browser-smoke.mjs`
2. 回退 `web/app/package.json` 中新增脚本
3. 保留文档作为历史记录

### 8.3 回滚影响

- 恢复到手工浏览器 smoke 状态

## 验证方案

### 9.1 构建验证

- `npm --prefix web/app run build`

### 9.2 测试验证

- 执行 `npm --prefix web/app run smoke:studio`

### 9.3 冒烟验证

- 校验脚本输出成功状态
- 校验 `.tmp/studio-smoke` 中生成 HTML 和 JSON

### 9.4 监控观察点

- 深链接登录态是否正确
- 未登录重定向是否正确
- 页面关键区块是否存在

## 设计结论

- 是否可实施: 是
- 实施边界: 仅新增浏览器 smoke 脚本和命令入口
- 需补充事项: 后续可再扩展到 report / activity 细粒度断言
