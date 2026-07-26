# Kimi K3 执行包：Lane C / T2-F LLM 运行时配置 403 权限诚实化（production-only）

你是 Kimi Code K3，由 Codex 主导、监督和最终验收。本包是一个窄、可回滚的 P0 生产实现微批。严格在新 Lane 分支工作，绝不触碰 `main`、线上容器或 `:3000`。

## 0. 不可越过的护栏

开始时先执行并在报告里记录：

```bash
pwd
git branch --show-current
git rev-parse HEAD
git status --short
```

预期：

- cwd：`/home/quboliu/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel-wt-uiux-c-ops`
- branch：`feat/202607192147-kimi-uiux-lane-c-t2f-llm-403`
- start HEAD：`3f6a26ecf91c1eee5ef7b6332e465c3b8da5cc15`
- 开始时 tracked worktree 必须干净；本 worktree 已有独立且被 ignore 的 `node_modules/`，不得删除、重装或 stage。

若任一护栏不符，立即停止，只报告，不修文件。

禁止：

- 不得 commit / push / merge / rebase / stash / 改 Git 配置。
- 不得启停容器、服务或任何端口，不得部署。
- 不得读取或修改后端、设计参照、实验室或归档目录。
- 不得改 messages、测试、API/types、package/lockfile、共享组件或任何非白名单生产文件。
- 不得运行 build、Vitest、全量 test、`npm ci` 或并行验证。
- 不得使用 subagent，不得使用 `pkill -f` / `pgrep -f`。

## 1. 先读证据，先对齐数量

只定向读取：

1. 目标页：`src/app/(dashboard)/tack/llm/page.tsx`
2. `ApiError` 真实契约：`src/lib/api/_client.ts`
3. `ApiError` 导出：`src/lib/api/index.ts`

经 Codex 与前后端源码独立对账，冻结文档中“六类页面 mutation”的算术是误写：

| 页面可见写分区 | 现有 mutation |
|---|---|
| 生成模型 | `generationMutation` |
| Embedding | `embeddingMutation` |
| Agent provider 绑定 | `bindingMutation` |
| 工具路由 | `toolRouteMutation` |
| Feature flags | `flagMutation` |

页面实际只暴露上述 **5 个写分区 / 5 个 mutation**。后端第 6 条特权端点是 vision 配置，当前页面没有 vision UI 或 mutation。你必须先独立在目标页确认上表是否与源码一致，并在报告写出结论；不得为凑“6”而新增 vision UI/API。如果页面实际还有第 6 个写 mutation，停止修改并只报告差异。

## 2. 唯一生产白名单

只允许修改：

- `src/app/(dashboard)/tack/llm/page.tsx`

只允许新建报告：

- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t2f-llm-403.md`

其他任何路径变更都是越界，必须停止。

## 3. 精确实现范围

### A. 只在真实 403 后锁定对应分区

1. 使用 `ApiError.status === 403` 判定真实禁止响应；不得靠 message 字符串猜测。
2. 为上述 5 个可见分区维护独立、累积的本页锁定状态。某个 mutation 首次返回 403 后：
   - 只锁定该分区的写控件；
   - 在该分区内持久显示 `t('tack.llm.adminOnlyRuntimeConfig')`；
   - 同时以 toast 告知同一文案；
   - 其余 4 个分区仍可输入、保存或立即变更。
3. generation/embedding 分区锁定后，必须真正 disable 本面板的输入与 Save；不能只加文案。
4. bindings/tool-routes 分区锁定后，必须真正 disable 该区 select；flags 分区锁定后，必须 disable 该区 boolean 开关。
5. 持久提示必须可见且与分区绑定；不得只有瞬时 toast。

### B. 统一错误处理，保持旧行为

1. 提取单一 403 处理契约，5 个 mutation 不得各写一套字符串判断。
2. 非 403 错误必须保持当前各 mutation 的错误反馈语义；不得把 400/500/网络错误误标为权限问题。
3. 锁定状态只在本页会话中累积；不得写 localStorage/cookie/全局 store。

### C. 硬边界

- 页面初始加载后五个分区均保持现有可写行为；不做预先只读。
- 不读 user/auth 对象，不猜 `is_admin`，不新增 `can_manage_runtime_config`，不实现 capability true/false/unknown。
- 不新增 vision 表单或 API，不改 mutation 载荷、query key、invalidate 契约或成功 toast。
- 不提前实现 T6-C 的查询错误、dirty 保护、按钮 dirty 门禁、字段分组、锚点、数值校验、行级 pending、a11y 全面重构或其他内联英文收编。
- 不新建共享组件；可在目标页内扩展现有私有组件。
- 页面只引用新 i18n key；Codex 会在后续补六语 messages。禁止新增内联 `zh ? ... : ...` 权限文案。

## 4. 可验收行为

1. 任何第一次写操作前，五分区全部可写。
2. generation 提交返回 403 后，只有 generation 输入/Save 锁定，其他四分区仍可操作。
3. 分别注入 embedding、bindings、tool-routes、flags 403 时，只锁定对应分区，且锁定可累积。
4. 持久提示和 toast 均使用 `tack.llm.adminOnlyRuntimeConfig`。
5. 同样的 mutation 返回非 403 时，不锁区，仍显示原错误语义。
6. 不存在 role/capability 预判、vision UI/API、整页 disabled 或其他 T6-C 预实现。

## 5. 报告

产出 `lane-c-t2f-llm-403.md`，必须包含：

- 护栏结果与开始 HEAD。
- 五个页面 mutation 对应五个可见分区的独立源码对账，并明确记录“后端六端点含未暴露 vision”这项冻结文档勘误。
- 统一 403 判定、独立锁区、持久提示、非 403 保持的实现证据。
- 明确证明未读 role、未实现 capability、未新增 vision、未改 API/query、未预做 T6-C。
- 验证结果、warning 是否新增。
- 报告写完后最后再执行一次 `git status --short`，把最终结果原样放入报告；不得在该步骤之后再改任何文件。

## 6. 只允许的串行自检

实现完成后严格串行（不得并行）：

```bash
git diff --check
./node_modules/.bin/eslint 'src/app/(dashboard)/tack/llm/page.tsx'
git status --short
```

不要运行 typecheck/Vitest/build；Codex 会补六语、行为测试并做完整门禁。
