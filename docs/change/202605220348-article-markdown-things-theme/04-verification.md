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

## 4. 部署步骤记录

当前阶段尚未更新 3000。按用户既有要求，先完成代码与本地验证，提交并推送后再部署 frontend 到 3000。

## 5. 验收标准对照

| 编号 | 验收项 | 状态 | 证据 |
| --- | --- | --- | --- |
| AC-1 | 所有前端 Markdown 默认 Things | ✅ 本地通过 | 所有调用点统一到 `MarkdownView`，默认 `theme="things"` |
| AC-2 | 样式作用域 | ✅ 本地通过 | 主题 CSS 作用域为 `.things-markdown` |
| AC-3 | Markdown 增强 | ✅ 本地通过 | Puppeteer 验证高亮、wiki link、tag、任务、表格、代码块 |
| AC-4 | 许可证 | ✅ 本地通过 | `obsidian-things-LICENSE.txt` |
| AC-5 | 构建部署 | ⚠️ 部分完成 | 构建通过，3000 部署待提交推送后执行 |
| AC-6 | 症状级验证 | ⚠️ 部分完成 | 3002 通过，3000 待部署后验证 |

## 6. 当前结论

代码已完成本地闭环，可进入提交、推送和 3000 部署验证。
