# Codex 批次三最终实施闭环门禁

继续同一 Kimi K3 session。上一轮事实修正已基本通过，但 Codex 对新方案做可实施性复核后，仍发现 6 个闭环缺口。请只编辑既有 `agentic/tasks/202607190854-all-pages-uiux-review-kimi/06-kimi-all-pages-uiux-upgrade-review.md`，不得改其他文件、不得调用子 agent、不得启动服务或运行测试。

## 1. P24/P25 selection handoff 必须落到共享 helper

P24 目前只写“sessionStorage selection key”，不足以直接实施；P25 的长 `?ids=` 也尚未复用该方案。请给出确定设计并同步两章：

- 新建准确共享文件，例如 `src/modules/paradigms/selection-handoff.ts`，定义版本化 key 前缀、`crypto.randomUUID()` id、payload kind（`draft-assets`/`fusion-ids`）、`createdAt`、读写与过期清理（例如 30 分钟）。
- 正常体量保持既有 `?assets=`/`?ids=`，超过一个明确、集中定义且有测试的编码 URL 预算时，发送端写 sessionStorage，改传 `?selection_key=<uuid>`；接收端先按 key 读、复用现有 parser 校验 kind/shape，缺失/过期/跨 tab 时显示可恢复错误态并返回确定来源。
- 不要读取任意 sessionStorage key；只能拼版本化前缀 + 校验 UUID。不要一次性读后立即删除，必须允许刷新；按 TTL 清理。
- P24 三个发送端、P25 两类发送端、两个接收 page、共享 helper 与准确测试文件都要列入实施表/依赖。v2 后端 token 继续列后端请求。
- P25 验收必须加入超 URL 预算时 selection key、刷新仍可恢复、过期有错误态、选中项零丢失；不能只测试 15 个短 UUID。

## 2. P25 有界并发要有真实实现落点

原生 `Promise.allSettled` 不提供并发上限。请把实施项写成一个确定 helper（可与 `selection-handoff.ts` 同目录另建 `map-with-concurrency.ts`，或在 `fusion-page.tsx` 内实现 worker pool），明确并发 4、保持输入顺序、每项 fulfilled/rejected 结果；不要让 #2/#3 重复声称 `allSettled` 自带背压。列准确单测文件。

## 3. P24/P25 “可取消”必须贯通 AbortSignal

现有 `src/lib/api/domains/paradigms.ts` 的 `createDraft/createFusionDraft` 不接收 signal；只在 Canvas 建 `AbortController` 无法取消网络请求。实施表必须加入：

- `paradigms.ts` 两个方法接收可选 `{ signal?: AbortSignal }`（或同等 options）并透传 `fetchApi`；
- 两个 Canvas 为每次起草创建 controller，取消/重试/卸载时 abort，忽略 AbortError，不把取消显示为失败；
- 取消只终止当前 LLM 草稿请求，不丢用户已经编辑的字段/已选来源；列准确测试落点与可量测 Network/状态验收。

## 4. P27 上传方案必须定案

不能继续写“若产品决定/若不开放”。本评审给出推荐并可直接实施：利用现有 `SpaceStudioStore.uploadFile`，在正式 `/studio` 的 **codeset scope 开启上传**，personal scope 显示 disabled 说明“切换到项目空间后可上传”；不新增后端能力。

准确方案：`studio/page.tsx` 明确启用该能力；`StudioShell` 只有在 `allowUpload && store instanceof SpaceStudioStore && !readOnly` 时把 `onUpload` 交给 FileTree，personal scope 通过新增的 unavailable reason/说明呈现，而不是伪造可用按钮。同步修正页面使命、空态 #4、实施 #11、验收与风险；P12 readOnly 壳行为不得改变。

## 5. P27 清理残留矛盾并定死模式语义

- 验收 #7 仍写“切文件操作有锁定反馈”，与 D-1 保留切换冲突；改为“切换前明示会终止当前生成，确认/执行后仍可切换并 abort 旧流”。
- 实施 #3 仍写“消灭硬编码英文 title”，真实是 zh/en 内联三元；改为“收编内联双语到 i18n key”。
- 实施 #13 不要“tab 语义或轻量 aria-pressed”二选一。定为 `tablist/tab/aria-selected` + 对应 `tabpanel` 的 `aria-controls/aria-labelledby` + 左右键/首尾键；或者定为 `role=group` + `aria-pressed`，二者只能选一。推荐 tab 语义，因为 reading/source/preview 是互斥视图。
- 测试落点写到确定新文件名，例如 `src/__tests__/studio/canvas-pane-mode-tabs.test.tsx`、`studio-shell-responsive.test.tsx`，并把 #13 纳入实施顺序。

## 6. P30 capability 初始态 fail-closed

补一句可执行状态机：`can_manage_runtime_config` 未返回/加载中/请求失败时写控件默认只读，只有显式 `true` 才启用；显式 `false` 显示管理员说明；旧后端无字段按 unknown 只读 + 后端请求提示。这样不会在 capability 到来前短暂开放写入。验收覆盖 unknown/false/true/403 四态。

完成后复扫 P21—P30，以下必须零残留：`若产品决定|若不开放|有锁定反馈|消灭硬编码英文|或轻量 aria-pressed|ids.*不设上限（圈选多少拉多少）`。保持 P21—P30 数量下限、矩阵、标题、P31 以后占位不变。只输出六项修正、读取证据、数量门禁与 git 写入边界。
