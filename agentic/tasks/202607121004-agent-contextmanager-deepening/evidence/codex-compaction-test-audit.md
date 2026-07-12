# 官方 Codex compaction 测试对标

## 取证基线

- 只读 clone：`/home/quboliu/WorkSpace/Aranya/ResumeProj/00-代码手术刀/.scratchpad/20260712-codex-context-compaction/codex`
- HEAD：`9e552e9d15ba52bed7077d5357f3e18e330f8f38`
- 分支：`main...origin/main`，工作树干净
- 本轮仅静态读取测试与实现，未运行 Rust 测试，未修改 Codex clone。

## 行为结论

| 场景 | 官方 Codex 行为 | 测试结论 |
| --- | --- | --- |
| token 超自动阈值 | 是；在下一 user turn 的 pre-turn，或同一 turn 的 tool continuation 前 mid-turn 压缩 | local/remote 均有 core integration；app-server 也验证 started/completed item |
| resume 后 token 仍超限 | 是；下一 user turn 前压缩 | 明确断言 resume 前不压，resume 后只压一次 |
| regular sampling 收到 `context_length_exceeded` | **否**；把 token 用量设为满窗，发 Error，结束 turn | 没有「reactive compact + replay regular request」 |
| local compact request 自身超窗 | 是；删除最旧 history item 及配对项后重试，直到成功或只剩一项 | manual 测试验证一次删除+重试；pre-turn failure snapshot 覆盖最终失败 |
| remote pre-turn compact 超窗 | **否**重试；一次 compact 失败后停止 turn | 断言无 post-compaction follow-up |
| remote v2 暂时网路/流失败 | 依 `stream_max_retries` 重试 | 断言失败 output 不污染 follow-up，只保留最后成功 summary |
| 连续多次压缩 | 支持 | 覆盖同 task 三次 auto、两次 manual、事件交错两次 auto、二次 compact 后 resume/fork |
| tool call/output 不变量 | 压缩前 history normalization 修复/拒绝 orphan；删旧项时联动删除配对项；remote trimming 改写 output 但保留 call/output 数量对等 | unit + remote integration 都有直接断言 |

仓内没有独立 `prompt_too_long` 语义；Responses 错误码以 `context_length_exceeded` 映射成 `ContextWindowExceeded`（`codex-rs/codex-api/src/sse/responses.rs:392-393,624-625`）。

## 自动触发与 local/remote

### Local auto

1. `multiple_auto_compact_per_task_runs_after_token_limit_hit`（`codex-rs/core/tests/suite/compact.rs:1058-1600`）
   - 在单一 task 内安排三次 high-token work response 与三次 summary response。
   - 断言每次压缩后只保留 environment、原 user message 与最新 prefixed summary（`1251-1271`）。
   - 对 7 个 request 的 normalized input 做整体等值，并断言总请求数恰好为 7（`1591-1599`）。
   - 注意：normalizer 主动过滤 `function_call_output`（`1217-1223`），所以该测试本身不是 pairing 硬门禁。

2. `auto_compact_runs_after_token_limit_hit`（`compact.rs:1605-1802`）
   - 第二个 turn 回报 330k tokens，超过 200k 阈值；第三个 user turn 前自动压缩。
   - 断言总共 4 个 request，只有 1 个 summary request（`1689-1705`）。
   - 后续 request 必须同时含前两个 user message、新 user message 与 summary（`1784-1801`）。

3. `auto_compact_runs_after_resume_when_token_usage_is_over_limit`（`compact.rs:1995-2104`）
   - 断言单次 over-limit completion 结束后尚不压缩（`2036-2050`）。
   - resume 后提交第一个 follow-up，才压缩一次，请求 `/v1/responses/compact`（`2084-2103`）。

4. `snapshot_request_shape_mid_turn_continuation_compaction`（`compact.rs:4001-4105`）
   - 第一个 model response 是 function call，且 token usage 超过 context window 的 95%（`4006-4018`）。
   - 断言 compact request 已带上该 call 的 output（`4071-4081`），并带 summarization prompt（`4083-4087`）。
   - snapshot 同时锁定 local compact request 与同 turn continuation request，说明 tool artifacts 在压缩前完整送入，summary 在压缩后进入同 turn continuation（`4089-4104`）。

### Remote auto

1. `remote_compact_runs_automatically`（`codex-rs/core/tests/suite/compact_remote.rs:1317-1443`）
   - tool call 回后上报超大 token 数，同一 turn 内自动 remote compact。
   - 断言 `ContextCompacted`、恰好一次 compact、session/thread headers（`1364-1382`）。
   - metadata 须为 `trigger=auto`、`reason=context_limit`、`phase=mid_turn`、`implementation=responses_compact`（`1383-1403`）。
   - compact 使用原 turn/window ID，follow-up 保留 turn ID 但换新 window ID，并携带 summary（`1411-1441`）。

2. app-server 端到端：
   - `auto_compaction_local_emits_started_and_completed_items`（`codex-rs/app-server/tests/suite/v2/compaction.rs:51-109`）。
   - `auto_compaction_remote_emits_started_and_completed_items`（`compaction.rs:113-255`）。
   - 两者都断言 `ContextCompaction` started/completed item ID 相同且 thread ID 正确；remote 另断言只调一次 `/v1/responses/compact` 与完整 compaction metadata。

3. remote legacy/v2 parity：
   - `remote_compaction_parity_manual_transcripts`（`codex-rs/core/tests/suite/compact_remote_parity.rs:118-145`）覆盖 assistant-only、reasoning+image、tool mix 与 full mix。
   - `remote_compaction_parity_pre_turn_auto` 与 `...mid_turn_auto`（`189-205`）。
   - 共享断言比对 compact request、post-compact follow-up 与 replacement history 整体 JSON（`215-245`）。这是 remote v1/v2 parity，**不是 local vs remote parity**。

## Context-window-exceeded 与重试

### Regular sampling：不自动压缩重试

`context_window_error_sets_total_tokens_to_model_window`（`codex-rs/core/tests/suite/client.rs:3447-3548`）：

- regular user request 返回 `context_length_exceeded`（`3453-3461`）。
- 断言 token usage 被设成 effective model window（`3510-3534`）。
- 断言发出 `ContextWindowExceeded` Error 并 TurnComplete（`3536-3546`）。

实现 `run_sampling_request` 在此错误上直接 `set_total_tokens_full` 并返错（`codex-rs/core/src/session/turn.rs:1174-1177`），不进入 regular stream retry，也不调 compaction。下一 user turn 可因 token 被标满而在 pre-turn 主动压缩，但失败的当前 turn 不会自动 replay。

### Local compact 请求超窗：删最旧项后重试

`manual_compact_retries_after_context_window_error`（`codex-rs/core/tests/suite/compact.rs:3454-3554`）：

- 配置首次 compact 回 `context_length_exceeded`，第二次成功（`3459-3481`）。
- 断言 warning 为 `COMPACT_WARNING_MESSAGE`，总 request 数为 3：1 个 user turn + 2 个 compact attempts（`3507-3520`）。
- retry input 恰好少一项，且首项发生变化，证明删的是 oldest item（`3522-3553`）。

实现会在 `turn_input_len > 1` 时调 `history.remove_first_item()` 并立即重试（`codex-rs/core/src/compact.rs:251-299`）。`remove_first_item` 若删到 call/output 任一侧，会联动删除 counterpart（`context_manager/history.rs:187-197`）。

`snapshot_request_shape_pre_turn_compaction_context_window_exceeded`（`compact.rs:4848-4938`）提供 5 个压缩失败回应，断言至少发出一次 compact、incoming user 不进 compact request，最终向用户报「ran out of room」并结束 turn。该测试没有断言确切 attempts 数或每次 pairing。

### Remote compact 超窗：不修剪重试

`snapshot_request_shape_remote_pre_turn_compaction_context_window_exceeded`（`codex-rs/core/tests/suite/compact_remote.rs:3588-3690`）：

- remote compact endpoint 返 400 `context_length_exceeded`。
- 断言 compact endpoint 恰好被调 1 次，regular responses 仍只有初始 turn，post-compact follow-up 为空（`3662-3672`）。
- 断言错误向用户透出（`3685-3687`）。

### 暂时失败与 budget

- `remote_compact_v2_retries_failures_with_stream_retry_budget`（`compact_remote.rs:1022-1130`）：安排 open failure + incomplete stream + success，断言总共 5 个 request，3 个 compact attempt 都有 trigger，follow-up 只含成功的 `RETRIED_COMPACT_SUMMARY`，不含失败 output（`1101-1128`）。
- `compaction_budget_exhaustion_fails_without_retry`（`codex-rs/core/tests/suite/rollout_budget.rs:283-340`）对 local 与 remote v2 都断言 `SessionBudgetExceeded` 并只有 1 个 request，不重试。
- `manual_compact_non_context_failure_retries_then_emits_task_error`（`compact.rs:3560-3633`）本应断言 stream retry 后 task error，但目前 `#[ignore]`，注释明说 main 行为 known-incorrect（`3556-3559`）。

## Tool call/output 不变量

### ContextManager unit contracts

1. 压缩错误重试删旧 history 时：
   - `remove_first_item_removes_matching_output_for_function_call`（`codex-rs/core/src/context_manager/history_tests.rs:750-770`）。
   - `remove_first_item_removes_matching_call_for_output`（`773-793`）。
   - `remove_first_item_handles_local_shell_pair`（`858-883`）。
   - `remove_first_item_handles_custom_tool_pair`（`1098-1120`）。
   - 四者都断言删除一侧后整对为空，不会留 orphan。

2. 发送前 history normalization：
   - `normalize_adds_missing_output_for_function_call`、`...custom_tool_call`、`...local_shell_call_with_id`（`history_tests.rs:1352-1469`）：release 中为缺失 output 补 synthetic `aborted`。
   - `normalize_removes_orphan_function_call_output` 与 `...custom_tool_call_output`（`1473-1502`）：release 中移除 orphan output。
   - debug build 的对应测试以 `#[should_panic]` 要求发现轨迹损坏（`1722-1787`）。
   - `normalize_removes_orphan_client_tool_search_output` 与 debug panic 版（`1791-1821`）；server-executed tool-search output 则允许没有 local call（`1823-1845`）。

不变量在 `history.rs:355-367` 明文定义：每个 call 都有 output，每个 output 都有 call。注意官方 production release 语义是「修复后继续」，不是 fail-closed。

### Remote compaction integration contracts

- `remote_compact_trims_function_call_history_to_fit_context_window`（`compact_remote.rs:1448-1568`）：大 output 改写成 `CONTEXT_WINDOW_TRUNCATED_OUTPUT_MESSAGE`，但 retained 与 trimmed 两个 call 都保留 output；断言 call=2、output=2（`1540-1565`）。
- `remote_compact_rewrites_multiple_trailing_function_call_outputs`（`1573-1689`）：并行的两个 trailing output 都改写，断言 call=3、output=3（`1653-1685`）。
- `auto_remote_compact_trims_function_call_history_to_fit_context_window`（`1693-1839`）：对 auto remote 路径重复同一契约，断言恰好一次 compact 且 call/output=2/2（`1789-1835`）。
- `remote_compact_trims_tool_search_output_to_empty_tools_array`（`1842-1945`）：保留 tool-search output item 和 call ID，只将巨大 tools 数组改为空（`1925-1942`）。

## 连续压缩、resume/fork 与失败

- `manual_compact_twice_preserves_latest_user_messages`（`codex-rs/core/tests/suite/compact.rs:3636-3884`）：恰好 5 个 request；第二次 compact 后最终 history 等于第一 user + 第二 user + 第二 summary，再接当前 user（`3742-3747,3860-3883`）。
- `auto_compact_allows_multiple_attempts_when_interleaved_with_other_turn_events`（`3887-3998`）：两次 auto compact 中间夹一个 function call/output；断言 6 个 request、2 个 summary request，且第二次 compact 前已发送 function output（`3967-3997`）。
- `compact_resume_and_fork_preserve_model_history_view`（`codex-rs/core/tests/suite/compact_resume_fork.rs:129-280`）：断言 compacted input 是 resume/fork input 前缀，各自最后 user message 正确，总 request=5。
- `compact_resume_after_second_compaction_preserves_history`（`285-416`）：走 `compact -> resume -> fork -> compact -> resume`；断言第二次 resume 请求包含第二 summary 与全部应保留 user history（`339-415`）。
- `auto_remote_compact_failure_stops_agent_loop`（`compact_remote.rs:1948-2044`）：remote 返回非法 compact payload 时，断言一次 compact、Error 前缀正确，且无 follow-up model request（`2011-2029`）。

## 测试缺口

1. **没有 regular sampling context-window 的自动压缩/replay 契约**。当前明确行为是报错结束，不是测试漏写；若 Code Scalpel 要 reactive recovery，必须自己定义语义。
2. **local pre-turn compact 连续 context overflow 测试断言较弱**：只要求 request 数 `>=2`、snapshot 和最终 Error，未断言每次减少、确切 attempts 或 pairing。
3. **local auto 的三次压缩形状测试会过滤 `function_call_output`**，不能代替单独 pairing gate；配对主要由 ContextManager unit 与 remote integration 保障。
4. **local vs remote replacement-history 没有 parity suite**。已有的 parity 是 remote legacy vs remote v2。
5. **local 非 context 失败测试被 ignore**，且注释承认当前 main known-incorrect。
6. **没有跨 turn 连续 compaction failure breaker 契约**。现有只验证单次 auto failure 停当前 loop，以及请求内 stream retry budget；未测「下一 turn 是否/何时重试」与 circuit breaker。
7. **debug/release invariant 语义不同**：debug 对 orphan/missing pair panic，release 修复后继续。标准 debug test run 不会运行 release 修复断言。

## 对 Code Scalpel 的直接启示

1. 可借鉴 Codex 的 `remove_first_item + remove_corresponding_for` 契约：任何预算修剪都以 call/output pair 为最小不可分单位。
2. 不应照搬 release 静默修复。Code Scalpel 的全轨迹真源要求更强；若为中断 call 补 `aborted`，应作为明确、可审计的 repair decision，而非 Snip 式删除。
3. 官方 Codex 的主路是 proactive token accounting，不是 regular prompt-too-long 后原地救火。Code Scalpel 应先完善 full-request preflight；若仍保留 reactive retry，需要「确实减少 + pairing-valid + 只重试一次」的独立契约。
4. 需要补一个 Code Scalpel 自有的跨 Adapter contract suite：local summary、remote summary（若未来存在）、window、store replay 与 provider wire 都跑同一组 pairing/连续压缩/failure fixtures。
