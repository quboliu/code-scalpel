---
name: frontend-verify
description: 用 puppeteer 对真实部署的前端做症状级验证——截图 + 量 DOM 几何 + 收集 console error，作为冒烟门禁。自动注入登录态（token 走 shell env，绝不 echo/落盘）。当用户说"验证前端/截个图看看/前端冒烟/puppeteer 验证/这个页面对不对/看看渲染效果"，或你改完前端要在 live 上拿症状级证据时调用。绝不模拟，只打真实 endpoint。
---

# frontend-verify

对**真实部署的前端**（默认 live 栈 `http://192.168.67.3:3000`）做症状级验证的 puppeteer harness。
它不是内置工具，是 `verify.cjs` + `Bash` 跑 + `Read` 看图 三者组合的固化封装。

## 为什么要它

CLAUDE.md 调试纪律：**不得用「代码能跑」（build / curl 200 / 单测通过）替代症状级验证**。
本 skill 就是拿症状级证据的标准手段——在真实浏览器里走用户实际路径，截图给人看 + 量 DOM
给机器判 + console error 当门禁。**绝不 mock、绝不只 curl 后端就宣称前端 OK。**

## 前置

- `puppeteer-core` 装在 `<repo>/scripts/node_modules`（harness 会自动按 repo 相对路径兜底解析）。
- 浏览器：`/usr/bin/chromium`（可用 `CS_CHROMIUM` 覆盖）。
- 凭证纪律：token 只走 shell env，**绝不 echo / 落盘明文**。demo 账号见
  `deployments/docker-compose.yml` 的 `NEXT_PUBLIC_DEFAULT_LOGIN_*`。

## 快速用法（CLI）

```bash
# 取 token（凭证只在 shell 内替换，不 echo）
export CS_TOKEN=$(curl -s -X POST http://localhost:8080/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@codescalpel.local","password":"<PWD>"}' \
  | node -e 'let d="";process.stdin.on("data",c=>d+=c).on("end",()=>{const j=JSON.parse(d);console.log(j.token||j.data?.token||"")})')

S=.claude/skills/frontend-verify/verify.cjs   # symlink 投射后的路径

# 截图某页（自动登录态）→ /tmp/x.png，并报 console error（有错退码 1）
node $S shot /workbench/draw /tmp/draw.png

# 只加载并报 console error
node $S errors /workbench/doc
```

截出来的 PNG 用 **Read 工具**直接看（多模态读图）。

> 也可让脚本自己登录：不设 `CS_TOKEN`，改设 `CS_EMAIL` + `CS_PASSWORD`（仍走 env，不 echo）。

## 库用法（复杂场景：交互后截图 / 量几何 / 多页对比）

`verify.cjs` 导出 `withPage(opts?, fn)`：自动 launch chromium + 注入登录态 + 收集 console
error + 结束打印错误数（有错置退码 1）。`fn(page, ctx)` 里 `ctx` 提供帮手：

| 帮手 | 作用 |
| --- | --- |
| `ctx.goto(url, settleMs=2500)` | 导航 + 等异步组件（mermaid/monaco）画完 |
| `ctx.shot(outPath)` | 截图 |
| `ctx.measure(selector)` | 量元素 `{w,h,x,y}`（结论靠量不靠看） |
| `ctx.clickText(texts)` | 按可见文字点 button/a |
| `ctx.evaluate(fn,...args)` | 直透 page.evaluate |
| `ctx.errors` | 已收集的 console error 数组 |

写个临时脚本 `/tmp/v.cjs`：

```js
const { withPage } = require('<repo>/.agents/skills/frontend-verify/verify.cjs')
withPage(async (page, ctx) => {
  await ctx.goto('/workbench/draw')
  // 切到 Source 视图后截图
  await ctx.clickText(['源码', 'Source'])
  await ctx.sleep(2000)
  await ctx.shot('/tmp/draw-source.png')
  // 量 MyBucket 侧栏几何，跨页对比
  const draw = await ctx.measure('aside')
  await ctx.goto('/workbench/doc')
  const doc = await ctx.measure('aside')
  console.log('ALIGNED:', JSON.stringify({ draw, doc }))
})
```

```bash
export CS_TOKEN=$(...)   # 同上
node /tmp/v.cjs          # 退码 0 = 无 console error
```

## 配置（env）

`CS_BASE_URL`(默认 live 前端) · `CS_API_URL`(login 用) · `CS_TOKEN` · `CS_EMAIL`/`CS_PASSWORD`
· `CS_CHROMIUM` · `CS_VIEWPORT`(默认 `1500x920`) · `CS_HEADFUL`(=1 非 headless 调试)。

## 已知坑

- **Monaco 假阴性**：`@monaco-editor/react` 经 jsdelivr CDN 异步加载，headless 首查
  `.monaco-editor` 可能还没出来（显示 "Loading…"）；多等几秒或重载后再查，别误判成 bug。
- **登录态**：必须先 `goto` 同源页面再写 localStorage（localStorage 绑 origin）；harness 已处理。
- **别动 docker**：本 skill 只读地观察 live，**绝不** `docker compose up/build/recreate`（会动生产卷）。
- **改了代码要先部署再验**：harness 打的是 live，未部署的本地改动它看不到。
