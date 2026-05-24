# 04 部署与验证

## 文档信息

- Task ID: 202605232144-doc-card-things-preview
- 需求标题: 文档集合文章卡片 Things 主题预览美化
- 日期: 2026-05-23
- 执行人: Codex
- 部署环境: 本地开发环境，前端 `http://127.0.0.1:3002`，后端 `http://127.0.0.1:8080/api/v1`

## 1. 构建 / 编译检查

| 项目 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| 依赖安装 | `npm ci` | 通过 | 首次构建前 `node_modules` 缺失；安装成功后 npm audit 报告 28 个既有漏洞告警 |
| 前端构建 | `npm run build` | 通过 | `/doc-collections` 构建成功，First Load JS 约 202 kB |

## 2. 单元测试

| 模块 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| Markdown 相关测试 | `npm test -- markdown` | 通过 | 4 个测试文件、16 个测试通过 |

## 3. 集成测试

| 场景 | 步骤 | 结果 | 备注 |
| --- | --- | --- | --- |
| 文档列表接口鉴权 | 未带 token 请求 `/document-collections` | 通过 | 后端返回需要 Authorization，确认页面验证需登录 |
| demo 登录 | 浏览器验证脚本调用 `/auth/login` | 通过 | 使用本地 demo 账号获取 token 并写入 localStorage |

## 4. 核心场景冒烟验证

| 场景 | 预期 | 实际结果 | 是否通过 |
| --- | --- | --- | --- |
| Things 卡片预览 | 每张文章卡片显示 Things 渲染预览 | 桌面/移动均 `previewCount=10`，`previewWithHeadings=10`，`previewWithTables=4` | 通过 |
| 预览交互隔离 | Markdown 内部链接不抢卡片点击 | `clickableMarkdownLinks=0`，`firstPreviewPointerEvents=none` | 通过 |
| 无嵌套链接 | 卡片内不出现非法 `a a` | `nestedAnchors=0` | 通过 |
| 卡片打开文章 | 点击卡片打开详情页 | 跳转到 `/doc-collections/822d744c-6cc8-4d11-860d-157c7d1ab22f` | 通过 |
| 删除按钮键盘行为 | Enter/Space 不触发卡片打开 | 桌面/移动 Enter 和 Space 均弹出删除确认且停留 `/doc-collections` | 通过 |
| 桌面截图 | 桌面卡片预览无重叠，视觉接近参考截图 | 已保存桌面截图 | 通过 |
| 移动截图 | 移动端卡片预览无重叠 | 已保存移动截图 | 通过 |
| Console | 页面无明显运行时错误 | `consoleMessages=[]` | 通过 |

## 5. 部署步骤记录

1. 在 `web/app` 执行 `npm ci` 安装依赖。
2. 执行 `npm run build` 进行生产构建。
3. 执行 `npm run dev -- -H 0.0.0.0 -p 3002` 启动本 worktree 前端服务。
4. 执行 `node docs/change/202605232144-doc-card-things-preview/research/verify-doc-card-preview.mjs` 进行浏览器冒烟验证。

## 6. 实际验证结果

### 6.1 成功项

- 构建通过。
- Markdown 相关测试通过。
- 桌面与移动浏览器验证通过。
- agy 最终评阅同意交付。

### 6.2 失败项

- 首次 `npm run build` 失败：`next: not found`，原因是依赖未安装。已通过 `npm ci` 解决。
- 浏览器脚本前两次失败：分别为依赖解析路径和截图路径 URL 编码问题。已修复脚本。
- 补改后第一次浏览器验证失败：Next dev server 热更新状态异常导致 chunk 404。已重启 3002 服务后通过。

### 6.3 无法验证项

- 无。

## 7. 验证证据

- 验证结果: `docs/change/202605232144-doc-card-things-preview/research/verification-result.json`
- 验证脚本: `docs/change/202605232144-doc-card-things-preview/research/verify-doc-card-preview.mjs`
- 桌面截图: `docs/change/202605232144-doc-card-things-preview/screenshots/doc-card-preview-desktop-3002.png`
- 移动截图: `docs/change/202605232144-doc-card-things-preview/screenshots/doc-card-preview-mobile-3002.png`
- agy 最终评阅: 同意交付，无阻塞问题。

## 8. 验证结论

- 是否满足上线前最小验证要求: 是。
- 是否存在阻塞: 无。
