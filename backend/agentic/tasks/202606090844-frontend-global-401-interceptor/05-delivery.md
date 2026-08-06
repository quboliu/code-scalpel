# 05 交付与闭环

## 任务
深水三域复核后唯一经一手验证确认的真·小 bug：前端无全局 401 响应拦截 → 会话中途
token 过期时页面悬挂。本任务补全局拦截。

## 变更
web/app/src/app/providers.tsx：QueryClient 增 queryCache+mutationCache 的 onError
（handleSessionExpiry：ApiError.status===401 且当前 isAuthenticated → useAuthStore.logout()），
retry 改函数（401 不重试，其余等价原 retry:1）。复用现有 logout + DashboardLayout 跳转。

## 验证
tsc 通过；live puppeteer 双场景（有效 token 留 /codesets 0 error；无效 token 跳 /login）截图坐实。

## 闭环
Slice 闭环。深水三域（doccreation/前端/job-worker）至此正式收口：
- 真高价值（IDOR 修复 + 读写鉴权收口 + 词表二元收敛）早在 S1/S2 交付。
- 三域 probe 价值清单经一手复核/运行级证据全部落定：MarkdownPatcher（测试证伪 no-go）、
  bug4.2（原子 tx no-go）、job/worker #1 双执行（受控实验 locked_at 全程≤26s 证伪 no-go）；
  唯前端 401 为真·小 bug，已修并验证。
- 方法论教训落 memory（probe 系统性高估，证据三档：静态读<结构推理<运行产物）。

## backlog（非本次）
api.ts 3994 行拆分（机械维护性）；SSE 流 401（qaStream/explainStream 绕过 React Query）；
job/worker #5 重试 backoff。
