# 部署与验证

## 文档信息

- Task ID: 202605221317-profile-card-outline
- 日期: 2026-05-22

## 构建与单元测试

| 验证项 | 结果 | 证据 |
| --- | --- | --- |
| markdown heading helper 单元测试 | 通过 | `npm test -- markdown-headings.test.ts`，5 项通过 |
| MarkdownView heading DOM 一致性测试 | 通过 | `npm test -- markdown-view-heading-anchors.test.tsx`，与 helper 合并执行共 6 项通过 |
| 前端生产构建 | 通过 | `npm run build` 成功，`/codesets/[id]` 路由构建完成 |

## 评审验证

| 验证项 | 结果 | 处理 |
| --- | --- | --- |
| agy 设计评审 | 通过但要求补强 | 已采纳重复 heading id、局部滚动、代码块过滤、格式清洗、active 高亮等意见 |
| agy 代码评审 | 通过，建议细节优化 | 已采纳图片 alt、一致性、底部高亮、resize、移动端点击收起、渲染期 ref 反模式等意见 |
| 当前代理 subagent 评审 | 有 2 个 Medium、2 个 Low | 已采纳 id 一致性、布局滚动约束、DOM 测试；Setext heading 暂不扩大范围 |

## 部署步骤

执行：

```bash
docker compose -f deployments/docker-compose.yml up -d --build frontend
```

结果：

- `codescalpel-frontend` 已重新构建并启动。
- Compose 因依赖关系也重建并重启了 `codescalpel-server`，服务最终正常启动。
- 3000 端口页面返回 200。

## 症状级浏览器验证

验证地址：

```text
http://192.168.67.3:3000/codesets/d90cc154-53cc-4693-809b-94d201f26af0
```

使用 headless Chromium 登录默认管理员账号后验证：

| 场景 | 结果 | 证据 |
| --- | --- | --- |
| 桌面端 Profile Card 显示大纲 | 通过 | 大纲存在，条目数 14，首项为 `Gin Web Framework 深度画像报告` |
| 点击大纲项后正文局部滚动 | 通过 | 点击 `重要包` 后正文容器 `scrollTop` 从 0 变为 2251 |
| 大纲可收起 | 通过 | 点击收起后 `nav[aria-label="大纲"]` 消失，展开按钮存在 |
| 移动端可用性 | 通过 | 390px 宽度下大纲存在；点击条目后自动收起，展开按钮存在 |
| Mermaid 错误回归 | 通过 | 页面正文未出现 `Syntax error in text mermaid version` |

截图证据：

- `docs/change/202605221317-profile-card-outline/screenshots/desktop-profile-card-outline.png`
- `docs/change/202605221317-profile-card-outline/screenshots/desktop-profile-card-outline-collapsed.png`
- `docs/change/202605221317-profile-card-outline/screenshots/mobile-profile-card-outline-after-click.png`

## 已知限制

- 大纲解析当前覆盖 Profile Card 生成器使用的 ATX heading，不主动支持 Setext heading（`Title` + `=====`）。如后续生成器输出 Setext，再单独补。
- 浏览器验证覆盖了大纲出现、点击滚动、收起、移动端点击收起和 mermaid 错误回归；未做完整视觉人工验收。
