# Kimi K3 correction — T6-D `/tack/memory` Codex 审计缺陷修正

继续同一个 Kimi K3 session。你已完成 T6-D 初版，Codex 已等你完整结束后做独立审计。不要扩大范围，只修下面列出的审计缺陷。

## 当前工作区与分支

- 仓库：`/home/quboliu/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel-wt-uiux-c-ops`
- 当前分支必须是：`feat/202607192147-kimi-uiux-lane-c-t6d-tack-memory`

开始前先运行：

```bash
git status --short --branch
```

如果不在该分支，或发现除 T6-D 白名单文件、Codex 管理的 `commands.md` / `prompts/` 以外的改动，立即停止。

## 可写范围

只允许修改：

- `src/app/(dashboard)/tack/memory/page.tsx`
- `src/__tests__/tack/memory-page.test.tsx`
- `messages/en.json`
- `messages/zh.json`
- `messages/zh-TW.json`
- `messages/ja.json`
- `messages/ko.json`
- `messages/ru.json`
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t6d-tack-memory-page.md`

不要修改 `commands.md`、prompt 文件、依赖、配置、后端、其它页面。不要 commit/push/deploy，不要触碰 `:3000` 或 main。

## Codex 审计发现的缺陷

请一次性修正：

1. **英文单数 count 错误**
   - 当前 `messages/en.json` 的 `tack.memory.countAll` 是 `{count} memories`，当只有 1 条时会显示 `1 memories`。
   - 本项目 `src/lib/i18n.tsx` 只做 `{var}` 替换，不支持 ICU plural。
   - 请在代码/messages 中做显式单数处理，例如新增 `countOne` key 并在 `filtered.length === memories.length && filtered.length === 1` 时使用。
   - 六语言 key set 必须仍完全一致；非英文可给合理本地化单数/通用表达。
   - 增加测试覆盖“1 条时英文显示 `1 memory`，不是 `1 memories`”。

2. **项目短链接可见前缀未 i18n**
   - 当前页面可见文本仍有硬编码 `proj {id}`。
   - 请新增 i18n key（例如 `projectShortLabel`），用 `t('tack.memory.projectShortLabel', { id })` 渲染可见链接文本。
   - `aria-label` 继续使用 `viewProject` 或你认为更合适的 i18n key。
   - 更新测试断言。

3. **promote pending 仍显示硬编码 `...`**
   - 当前按钮 pending 文案为 `...`，不满足“可见文案收编”。
   - 请新增 i18n key（例如 `promoting`），pending 时显示本地化文案/省略号形式（如 `Promoting…`）。
   - 增加或调整测试，覆盖 pending 文案或至少覆盖页面不再硬编码 `...`。

4. **报告同步修正**
   - 更新 T6-D 报告：说明 Codex 审计发现上述缺陷，K3 已修正；更新 key 数量、测试数量和命令结果。
   - 不要声称“全部可见文案收编”除非上述三处都已处理。

## 必跑自检

运行并记录：

```bash
git diff --check
npm run test -- src/__tests__/tack/memory-page.test.tsx
npm run test -- src/__tests__/tack
npm run typecheck
npm run lint -- --file "src/app/(dashboard)/tack/memory/page.tsx" --file src/__tests__/tack/memory-page.test.tsx
```

再运行六语言 `tack.memory` key-set 检查，确认 key 完全一致、无空值。

## 最终输出

只输出：

- 修改文件列表；
- 自检结果；
- 是否有阻塞；
- 不要 commit/push/deploy。
