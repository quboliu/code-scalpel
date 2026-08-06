# 04 部署与验证：范式镜像空间

- **task-id**：202607160057-paradigm-mirror-space

## 一、单元测试

- 新增 `src/__tests__/components/paradigm-space-hrefs.test.ts`（3 条）：实例列表 ⇄ 空间路由一一对应；实例详情 href 与列表页同前缀；kind 静态段不与 `[id]` UUID 撞名。
- 新增 `src/__tests__/components/paradigm-space-card.test.tsx`（2 条）：展开前不拉 links（懒加载防 N+1）→ 展开后拉取并水合实例、href 直达实例页；卡头是范式详情入口。
- 首轮红 ×2（未 mock i18n / 本仓无 jest-dom matcher），修正后 **5/5 绿**。

## 二、质量门

- `npm run gate` **全绿（exit 0）**：lint + typecheck + OpenAPI drift + test + build；构建产物含三条新路由 `/paradigms/{codeset,document,diagram}`（各 ~175B 薄壳 + 310kB 首载，与货架页同级）；studio-ST smoke 正确判定「本次改动不涉及 studio 相关路径」跳过。

## 三、部署

- `docker compose up -d --build frontend`（compose 项目 code-scalpel）：镜像重建成功，`codescalpel-frontend` 容器重建并启动；`curl :3000/paradigms/codeset` → 200。

## 四、症状级验证（frontend-verify，真实部署栈 + 用户实际路径）

打真实边缘 `http://localhost:8000`（同源反代），`withPage({auth:false})` + 真实登录表单走 BFF cookie（admin demo 账号，凭证只走 shell env）。两轮脚本（`scratchpad/verify-mirror.cjs` / `verify-expand.cjs`），逐步截图 + 量 DOM：

| 步骤 | 证据 | 结果 |
| --- | --- | --- |
| 登录 → `/codesets` 翻转开关 | `a[href="/paradigms/codeset"]` 量得 89×28 @(1018,93)，截图 01 | ✅ |
| 点 ✦Paradigms → 空间页 | URL=`/paradigms/codeset`；面包屑 My Assets / ✦ Paradigms / Codeset；标题「✦ Codeset paradigm space」；卡片带 Codeset+System 徽章、⇄ 1 linked、v1、展开钮「⇄ Linked instances (1)」；截图 02 | ✅ |
| 展开卡片（懒加载） | 点击文本匹配「Linked instances」按钮 → 内嵌实例行「apache-couchdb」出现，chevron 翻转；截图 03b | ✅ |
| 点实例直达 | 跳转 `/codesets/71d53ed7-…`（apache-couchdb 工作区）；截图 04b | ✅ |
| 空间页切回实例 | 点开关「Codeset」→ URL=`/codesets` | ✅ |
| `/doc-collections` 翻转开关 | `a[href="/paradigms/document"]` 量得 89×28；截图 05 | ✅ |
| `/diagram-sets` 翻转开关 | `a[href="/paradigms/diagram"]` 量得 89×28；截图 06 | ✅ |
| 文档详情灵魂条 | `/doc-collections/f07f02e5-…` header 下方渲染「✦ Paradigms · System 空文档范式 v1 · + Extract」，与 codeset/diagram 详情对等；截图 07 | ✅ |
| console error 门禁 | 两轮全程 **CONSOLE_ERRORS: 0** | ✅ |

### 插曲（诚实记录）

- 首轮脚本 `button[aria-expanded="false"]` 首个匹配点到了顶栏头像菜单（截图 03 为 Profile 下拉）、`querySelector('header')` 抓到顶栏而非工作区 header → 两处「未出现」均为**脚本选择器误伤**，非功能缺陷；第二轮按钮文本精准匹配后全部坐实。
- 验证数据面：live 栈当前 codeset 范式 1 条（1 绑定）、document 范式 1 条；空间页网格/水合/懒加载在该数据量下全部走真。

## 五、结论

八个验收点全过，console error 零。功能与 03 设计一致，无已知回归（`/paradigms` 货架与范式详情页仅内部函数抽取，gate 全量测试通过）。
