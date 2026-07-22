# T8-C 续包：完成遗漏交付并根治确认密码 aria 关联

上一轮 T8-C 在写入三份源码后自然结束，**尚未**写入六语 messages、页面专属测试或报告。因此本轮不是重做设计，而是把同一已授权包完整交付并修正已审计到的无障碍边界。你仍是主实施者，直接完成，不要提问。

## 唯一可写白名单

- `src/app/login/page.tsx`、`src/app/register/page.tsx`、`src/app/globals.css`（仅原 prompt-90 已授权范围内的必要根治）；
- 六个 `messages/*.json`，仅 `register.error.*` 的本批最小新增键；
- 新建 `src/__tests__/auth/auth-pages.test.tsx`；
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-a-t8c-auth-pages.md`；
- 本 prompt。不改任何其它文件。

## 必须完成的遗漏

1. 六个 locale 都新增且仅新增必要 key，至少包括昵称少于 2 个字符的字段级错误，以及确认密码已匹配的 live 状态文案；保留既有 `passwordLength`/`passwordMismatch`，六语言 key 集严格一致、JSON 有效、保持原排序。
2. 新建真正的 Vitest + Testing Library 页面测试，不得只作快照。按 prompt-90 的六项最低契约覆盖 AuthCard/TopNavbar/Cody、next/image、login autofocus 和单一 alert、safeRedirect 保留、注册字段级 `aria-invalid`/`aria-describedby`、持久规则、live 匹配状态、trim 后注册参数、响应式 grid 与 globals 三 class 的 source contract。
3. 写入诚实报告：列出所有文件、P02/P03 对应实现、测试覆盖建议、尚待 Codex 运行的验证、以及本轮是否遵守禁令。

## 必须根治的已发现缺口

现实现中当密码非空、确认密码为空时，提交会令 confirm 字段 `aria-invalid=true`，但 `aria-describedby` 因 `hasConfirm=false` 而缺失，读屏无法关联对应错误。这不满足字段级错误的精确关联。请根治，而不是测试绕过：

- 任何 `fieldErrors.confirm` 非空时，确认密码输入必须有一个实际存在、唯一、内容对应的描述节点，并通过 `aria-describedby` 精确关联；
- 非空确认密码的匹配/不匹配 live 状态仍只保留一个清晰的状态说明，避免同一错误重复播报；空确认值不可误报“已匹配”；
- 用户编辑 password 或 confirm 后，不能残留过期的 confirm 失配/invalid 状态；用最小、清晰的状态更新处理，不改 auth 行为。

保留已有 `safeRedirect`、真实 submit 调用、AuthCard、next/image、TopNavbar、Cody 与三条 globals class 的 token 方向；不新增无功能入口。

## 禁令

不要运行 shell/terminal/Bash/Python/Node/Git/npm/pnpm/yarn/Vitest/typecheck/lint/build/服务/端口/浏览器/Docker/网络，也不要创建子 agent、commit 或 push。完成后直接给出摘要；Codex 会独立验证。
