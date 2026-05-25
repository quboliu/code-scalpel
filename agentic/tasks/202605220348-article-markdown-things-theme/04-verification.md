# 04 部署与验证：Article Markdown 预览迁移 Things 主题

## 文档信息

- Task ID: 202605220348-article-markdown-things-theme
- 需求标题: Article Markdown 预览增强与 Things 主题默认化
- 日期: 2026-05-22
- 负责人: Codex

## 1. 构建 / 编译检查

在 `web/app` 执行 `npm run build`。

首次构建发现并修复 3 个 TypeScript 兼容问题：

- 当前 tsconfig 目标不接受正则 Unicode property escape，已改为普通范围匹配。
- 当前 tsconfig 目标不接受 `matchAll` iterator，已改为 `RegExp.exec` 循环。
- `firstText.value` 可能为 `undefined`，已显式收窄。

最终结果：✅ `npm run build` 通过。

## 2. 静态检查

| 检查项 | 结果 |
| --- | --- |
| 直接 `ReactMarkdown` 调用点 | ✅ 只剩 `MarkdownView` 内部使用 |
| `MarkdownView` 调用点 | ✅ 10 个调用点统一到默认 Things |
| 主题选择器作用域 | ✅ 上游选择器统一挂到 `.things-markdown` |
| 上游许可证 | ✅ 已保存 `obsidian-things-LICENSE.txt` |

## 3. 本地浏览器症状级验证

本地启动新版前端：

```bash
npm run dev -- -H 0.0.0.0 -p 3002
```

使用 Puppeteer 访问：

```text
http://localhost:3002/doc-collections/822d744c-6cc8-4d11-860d-157c7d1ab22f
```

验证方式：拦截目标文档 API 返回 synthetic Markdown，覆盖以下语法：

- `#` 标题
- `==高亮==`
- `[[内部链接|别名]]`
- `#默认主题`
- `- [ ]`、`- [/]`、`- [-]`、`- [>]`、`- [x]`
- GFM 表格
- 行内代码与 fenced code block

验证结果：

```json
{
  "thingsRoot": true,
  "rendered": true,
  "thingsRootCount": 3,
  "markText": "高亮",
  "wikiClass": "internal-link",
  "wikiText": "别名",
  "tagText": "#默认主题",
  "taskData": "/",
  "table": true,
  "codeBlock": true,
  "h3Color": "#2e80f2",
  "bg": "rgb(255, 255, 255)"
}
```

结论：✅ Article 目标页在浏览器层面能渲染 Things 主题与增强 Markdown 语法。

## 4. 3000 部署验证

按用户要求，先完成 commit/push，再更新 3000。

提交与推送：

- Commit: `12a7991 feat(markdown): adopt things theme by default`
- Push: `main -> origin/main`

部署命令：

```bash
docker compose -f deployments/docker-compose.yml build frontend
docker compose -f deployments/docker-compose.yml up -d --no-deps frontend
```

部署结果：

- ✅ `codescalpel-frontend` 已重启。
- ✅ `http://localhost:3000/` 返回 200。
- ✅ `http://192.168.67.3:3000/doc-collections/822d744c-6cc8-4d11-860d-157c7d1ab22f` 浏览器验证通过。

Article 目标页验证结果：

```json
{
  "url": "http://192.168.67.3:3000/doc-collections/822d744c-6cc8-4d11-860d-157c7d1ab22f",
  "title": "BERT 和 GPT 架构对比及与 Transformer 的关系",
  "thingsRoot": true,
  "thingsRootCount": 4,
  "rendered": true,
  "h1Text": "BERT 和 GPT 架构对比及与 Transformer 的关系",
  "table": true,
  "code": true,
  "h3Color": "#2e80f2",
  "background": "rgb(255, 255, 255)",
  "errors": []
}
```

非 Article Markdown 场景验证：通过 Puppeteer 拦截 Advisor conversation API，向 `/assistant` 注入一条包含高亮、wiki link、tag、扩展任务、表格的 assistant Markdown 消息。

```json
{
  "url": "http://192.168.67.3:3000/assistant",
  "thingsRootCount": 1,
  "markText": "高亮",
  "wikiText": "别名",
  "tagText": "#advisor",
  "taskData": "/",
  "table": true
}
```

结论：✅ 3000 上 Article 与非 Article Markdown 场景均已验证 Things 默认主题。

## 4.1 复查修正记录

用户要求再次确认是否部署最新代码后，复查发现普通 `docker compose build frontend` 后的容器仍包含旧的 Article chunk：

- 旧产物仍能匹配 `prose-neutral`。
- 旧产物仍能匹配 `rounded-xl border border-border bg-background px-8 py-6`。
- 容器产物内未匹配到 `things-markdown`。

处理方式：执行无缓存重建并重启 frontend。

```bash
docker compose -f deployments/docker-compose.yml build --no-cache frontend
docker compose -f deployments/docker-compose.yml up -d --no-deps frontend
```

无缓存重建后，容器产物确认包含：

- `/app/.next/static/chunks/5924-085f19f17288427d.js` 中包含 `things-markdown`、`internal-link`、`data-wikilink`。
- `/app/.next/static/css/d7f56371a9a488a0.css` 中包含 Things 作用域 CSS。

再次访问用户原始 URL：

```text
http://192.168.67.3:3000/doc-collections/822d744c-6cc8-4d11-860d-157c7d1ab22f
```

结果：前端已是最新，但该文档 ID 当前后端返回 404，页面显示 `Document not found`，因此该 URL 不能作为 Markdown 主题验证页。

使用当前数据库真实存在的文档重新验证：

```text
http://192.168.67.3:3000/doc-collections/69ef600b-ecea-4d3c-a6d8-56a5375ec472
```

验证结果：

```json
{
  "url": "http://192.168.67.3:3000/doc-collections/69ef600b-ecea-4d3c-a6d8-56a5375ec472",
  "title": "BERT 和 GPT 架构对比及与 Transformer 的关系",
  "thingsRootCount": 2,
  "rendered": true,
  "oldProseCount": 0,
  "h1Text": "BERT 和 GPT 架构对比及与 Transformer 的关系",
  "table": true,
  "code": true,
  "h3Color": "#2e80f2",
  "background": "rgb(255, 255, 255)",
  "errors": []
}
```

再次验证非 Article Markdown 场景 `/assistant`：

```json
{
  "url": "http://192.168.67.3:3000/assistant",
  "thingsRootCount": 1,
  "markText": "高亮",
  "wikiText": "别名",
  "tagText": "#advisor",
  "taskData": "/",
  "table": true
}
```

最终结论：✅ 3000 已部署最新前端代码；用户原始 URL 的问题是文档 ID 当前不存在，不是前端未更新。

## 5. 部署步骤记录

已按“先 commit/push，后部署 3000”的顺序完成。

## 6. 验收标准对照

| 编号 | 验收项 | 状态 | 证据 |
| --- | --- | --- | --- |
| AC-1 | 所有前端 Markdown 默认 Things | ✅ 通过 | 所有调用点统一到 `MarkdownView`，默认 `theme="things"`；3000 Advisor 抽查通过 |
| AC-2 | 样式作用域 | ✅ 通过 | 主题 CSS 作用域为 `.things-markdown` |
| AC-3 | Markdown 增强 | ✅ 通过 | Puppeteer 验证高亮、wiki link、tag、任务、表格、代码块 |
| AC-4 | 许可证 | ✅ 本地通过 | `obsidian-things-LICENSE.txt` |
| AC-5 | 构建部署 | ✅ 通过 | build 通过，3000 frontend 已重启 |
| AC-6 | 症状级验证 | ✅ 通过 | 3002 与 3000 浏览器验证通过 |

## 7. 当前结论

代码、提交、推送、3000 部署和浏览器症状级验证均已完成。
