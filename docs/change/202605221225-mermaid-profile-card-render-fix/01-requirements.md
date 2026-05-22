# 需求分析

## 需求背景

用户在访问 `http://192.168.67.3:3000/codesets/d90cc154-53cc-4693-809b-94d201f26af0` 时，页面底部出现 Mermaid 渲染报错：

```text
Syntax error in text
mermaid version 11.13.0
```

这是用户可见的页面级缺陷，不能只靠代码推断处理，必须先确认现象，再定位触发输入，最后修复并做症状级验证。

## 目标

- 在浏览器或等价客户端渲染层确认该页面确实出现 Mermaid 报错。
- 查明是哪个 Markdown 内容或 Mermaid fence 触发解析失败。
- 修复页面渲染路径，使非法或非 Mermaid 内容不会在页面底部显示 Mermaid 语法错误。
- 保留正常 Mermaid 图表渲染能力。
- 增加最小回归验证，覆盖本次触发模式。

## 非目标

- 不重写整套 Markdown 渲染器。
- 不调整 Profile Card 生成模型提示词，除非证据表明源内容生成阶段才是唯一合理修复点。
- 不改变其他 diagram engine 的渲染协议。

## 输入输出

- 输入：目标 codeset 页面、该项目的 Profile Card Markdown 内容、当前 MarkdownView/GraphRenderer 渲染实现。
- 输出：页面不再显示 Mermaid 语法错误；错误输入有可控降级；验证和命令记录落盘。

## 影响范围

- 前端 Markdown 渲染组件。
- codeset 详情页中的 Profile Card 预览。
- space 页面中 Markdown 文件预览。
- 使用 `MarkdownView` 的 agent/report/doc 页面可能间接受益。

## 约束条件

- 修改代码前必须完成需求、现状、方案文档。
- 需要靠页面级或组件级证据确认，不得用“构建通过”替代症状级验证。
- 保持 Mermaid 正常图表渲染，不把所有 `mermaid` fence 简单降级成纯代码。

## 风险点

- 修复过宽可能导致合法 Mermaid 图不再渲染。
- 只修 Profile Card 内容可能遗漏同一 MarkdownView 在其他页面复现。
- Mermaid 解析是异步客户端行为，SSR HTML 不包含错误文本，必须用浏览器环境验证。

## 验收标准

- 目标 URL 页面渲染后不再出现 `Syntax error in text` 和 `mermaid version 11.13.0`。
- 找到并记录触发报错的具体内容来源。
- 合法 Mermaid fenced code block 仍可通过组件测试或页面验证渲染。
- `npm run build` 或相关前端测试通过。
- `docs/change/202605221225-mermaid-profile-card-render-fix/04-verification.md` 与 `05-delivery.md` 完成闭环记录。
