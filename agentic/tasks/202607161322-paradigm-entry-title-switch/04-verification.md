# 04 验证（Claude 独立验收）

- **task-id**：202607161322-paradigm-entry-title-switch
- **分工**：codex 实施（账本见 commands.md #1–28），Claude 按本文档独立验收，不采信自查结论。

## 一、红线独立核查（静态）

| 项 | 手段 | 结果 |
| --- | --- | --- |
| `src/components/paradigms/` 只动三个文件 | `git diff --stat` | ✅ 仅 ParadigmViewTitle.tsx（新增）/ ParadigmSpaceFlip.tsx（删除）/ index.ts（barrel） |
| 旧开关零残留 | `grep -rn "ParadigmSpaceFlip" src e2e` | ✅ 零命中 |
| flipAria 零残留 | `grep -rn "flipAria" src messages e2e` | ✅ 零命中 |
| 新组件无 ✦ | `grep -n "✦" ParadigmViewTitle.tsx` | ✅ 零命中（测试还带 `not.toContain('✦')` 钉子） |
| `statParadigms` 保留有据 | grep 使用方 | ✅ 范式总列表页 list-page.tsx:97 仍在用，符合设计条件条款 |
| 实例标签文案不改名 | 三个 toolbar diff 逐行 review | ✅ 文章/Codesets/图谱集 原样传入 |
| document 计数「最轻请求」裁定 | 查 API 面：DocumentCollection 无计数字段、listDocuments 无分页参 | ✅ 已是最轻可用端点；仅空间页触发且有 React Query 缓存 |

## 二、门禁

- `npm run check`：exit 0。
- `npm run gate`：最终 exit 0（lint + typecheck + OpenAPI drift + 710 测试 + build；ST smoke 判定不涉 studio 路径跳过）。
- 途中两次 gate 红均为**存量 flake** `composer-browse-modal.test.tsx`（与本任务 diff 零交集，单跑绿、并发红）。已根治：`findAllByText` 在首个匹配即 resolve、预览面板第二个匹配晚一个 effect tick，长度断言改入 `waitFor` 重试语义。修后 gate 绿。

## 三、部署 + 浏览器走查（真实栈 :8000，真实登录，console error 门禁）

`docker compose up -d --build frontend` 两轮（codex 版 + 镜像文案修正版）均 exit 0。

verify-title-switch.cjs（frontend-verify harness，`auth:false` + 登录表单）最终一轮：

- `/doc-collections`：h1=Articles，范式段为 Link → `/paradigms/document`，无 ✦，旧翻转开关消失 ✅
- `/codesets`：h1=Codesets，同上 → `/paradigms/codeset` ✅
- `/diagram-sets`：h1=Diagram sets，同上 → `/paradigms/diagram` ✅
- `/paradigms/document`：h1=Paradigms，实例段为 Link，点击回切实际落地 `/doc-collections` ✅
- CONSOLE_ERRORS: 0 ✅
- 截图 t1–t4 目测：两段词+数对称、竖分隔线、非 active 侧同字号同字重灰色，商业化质感与列表页标题浑然一体。

## 四、验收修正（记 1 处设计缺口，0 处 codex 偏差）

- 空间页实例标签原设计误用 `paradigms.targetKind.*`（文档/图集），与列表页文案（文章/图谱集）镜像两侧不同名。修正：新增 `paradigms.instanceLabel.{codeset,document,diagram}` 并改键取值；03-design.md 已附记。复验截图确认空间页显示「Articles 119 ｜ Paradigms 86」，与列表页完全对称。
