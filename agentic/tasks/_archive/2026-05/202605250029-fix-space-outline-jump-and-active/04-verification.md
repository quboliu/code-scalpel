# 部署与验证

## 文档信息

- Task ID: 202605250029-fix-space-outline-jump-and-active
- 日期: 2026-05-25
- 验证人: Claude

## 1. 部署步骤

修复在 worktree 分支 `fix/space-outline-jump-and-active` 上完成，对应物理路径
`/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/fix/space-outline`。

部署到验证环境 `192.168.67.3:3000` 的流程：

1. `cd web/app && DOCKER_BUILDKIT=1 docker build --build-arg NEXT_PUBLIC_API_URL=http://localhost:8080 -t code-scalpel:fix-outline .`
2. `docker stop codescalpel-frontend`（停掉主线容器）
3. `docker run -d --rm --name codescalpel-frontend-fix --network deployments_codescalpel -p 3000:3000 -e NEXT_PUBLIC_API_URL=http://localhost:8080/api/v1 -e NEXT_PUBLIC_DEFAULT_LOGIN_EMAIL=... -e NEXT_PUBLIC_DEFAULT_LOGIN_PASSWORD=... code-scalpel:fix-outline`
4. `curl -sS http://192.168.67.3:3000/login` 得到 `http=200` 确认上线

正式上线（验证后 merge to main）将通过常规 `docker compose up -d --build frontend`
重建 `code-scalpel:latest` 完成。

## 2. 构建与单测

| 检查 | 命令 | 结果 |
| --- | --- | --- |
| Next.js 生产构建 | `cd web/app && npm run build` | ✅ Compiled successfully，33 静态页生成正常 |
| Vitest 单元测试 | `cd web/app && npm run test` | ✅ 14 files / 100 tests passed |
| TypeScript 类型 | `npx tsc --noEmit` | ⚠️ 既有失败：`src/__tests__/tasks/services-i18n.test.tsx:115,138`（ObservabilityGenerationSummary fixture）—— 验证 main 分支同样存在，与本次改动无关 |
| Docker 镜像 build | `DOCKER_BUILDKIT=1 docker build -t code-scalpel:fix-outline .` | ✅ 342MB，构建耗时约 3 分钟 |

## 3. 症状级（puppeteer）验证

复用脚本：`/tmp/verify-outline.mjs`、`/tmp/verify-live-mid-scroll.mjs`，
原始报告：`/tmp/verify-outline-before-main.json`、`/tmp/verify-outline-after-fix-v2.json`、`/tmp/verify-live-mid-scroll.json`。

### 3.1 三模式点击 + 滚动联动总览

| 模式 | 点击 outline 末尾条目 scrollTop 变化 | 滚到底 active 条目数 |
|------|-------------------------------------|----------------------|
| Live  | before: 0→0 ❌ → after: 0→**6444** ✅ | before: 0 ❌ → after: 1 ✅ |
| Read  | before: 0→0 ❌ → after: 0→5310 ✅    | before: 0 ❌ → after: 1 ✅ |
| Split | before: 0→0 ❌ → after: 0→5312 ✅    | before: 0 ❌ → after: 1 ✅ |

### 3.2 Live 模式 id 注入验证

```json
"liveDom": { "total": 14, "withId": 14, "withoutId": 0 }
```

14 个 H1-H6 全部带 id，prefix 为 `space-h-`，与 outline 算出的 id 完全一致。
样例：

- `<h1 id="space-h-gin-web-framework-深度画像分析报告">`
- `<h2 id="space-h-7-可继续深挖的问题清单">`

### 3.3 Live 模式中部滚动联动验证

防止"修复看似生效，其实是 isAtBottom 早返回造成的假阳性"：

```json
"midScrollTest": {
    "midScrollTop": 3235,
    "scrollHeight": 7142,
    "isAtBottom": false,
    "activeTexts": ["4.1 核心包调用热点"]
}
```

滚动到中间（scrollTop=3235），active 高亮变成"4.1 核心包调用热点"
（中部偏后的实际可视标题），不是末尾条目。证明 scroll listener +
getElementById 比对逻辑真正生效。

```json
"topScrollTest": {
    "activeTexts": ["Gin Web Framework 深度画像分析报告"]
}
```

滚回顶部时，active 高亮回到第一项。

## 4. 验收项逐条满足

| 编号 | 验收项 | 是否满足 | 证据 |
| --- | --- | --- | --- |
| VC1 | Live 模式点击 outline → scrollTop 变化 | ✅ | 0 → 6444 |
| VC2 | Read 模式点击 outline → scrollTop 变化 | ✅ | 0 → 5310 |
| VC3 | Split 模式点击 outline → scrollTop 变化 | ✅ | 0 → 5312 |
| VC4 | 滚动正文 → outline 对应条目高亮 | ✅ | 中部滚动 active="4.1 核心包调用热点"；顶部时 active=首项 |
| VC5 | build / test 通过，不引入新类型错误 | ✅ | npm run build / test 通过；既有 tsc 错误与本次无关 |

## 5. 部署后清理

验证通过后需要执行（在 commit + push 后）：

1. `docker stop codescalpel-frontend-fix`（停临时 fix 容器）
2. `cd deployments && docker compose up -d --build frontend`（用 main 上的代码
   重建 `code-scalpel:latest`，恢复 daemon-managed 容器）
3. `docker rmi code-scalpel:fix-outline`（按 CLAUDE.md Docker 纪律
   清掉试错镜像）

## 6. 已知限制

- 现有 i18n 测试（`services-i18n.test.tsx`）类型不通过为 main 已有问题，与本
  task 无关。
- 切换文件后 React state 中残留的 `activeHeadingId` 会在下一帧由 `useEffect`
  重置为新文件首项，从用户视角看会有约 16ms 的旧 active 残影，可接受。
- 同一 markdown 中重复标题的 dedupe 依赖 outline 端与 Plate 端按相同顺序
  遍历 + 同一 `createHeadingId` 计数。Plate 编辑过程中 element 引用稳定，
  本次实测样本（14 个 unique 标题）未出现重复。如未来出现重复标题导致
  dedupe 不一致，可在 SpaceShell 端把 prefix 扩展为 `${SPACE_HEADING_PREFIX}${path}-`
  以避免跨文件冲突。
