# Claude Code 2.1.88 Context Management Subsystem
## Port-Ready Specification for Code Scalpel pkg/agent

**Scope:** READ-ONLY analysis of CC 2.1.88's context management, producing a concrete, phased port specification for Go backend (`pkg/agent`). No modifications made to source code.

**Source Material:**
- CC 2.1.88 Reconstructed: `/src/query/tokenBudget.ts`, `src/query/deps.ts`, `src/query/config.ts`
- Compact services: `/src/services/compact/{autoCompact.ts, microCompact.ts, compact.ts, prompt.ts}`
- Memory & summarization: `/src/services/extractMemories/`, `/src/services/AgentSummary/`
- Main loop: `/src/query.ts`
- Analysis docs: `PROJECT_ANALYSIS.md`, `PROJECT_ARCHITECTURE_MAP.md`

---

## 1. TOKEN ACCOUNTING

### 1.1 Per-Turn Token Measurement

**Location & Implementation:**
- `src/query.ts:600–650` — token counting at query loop top, before API call
- `src/utils/tokens.ts` — `tokenCountWithEstimation(messages)` is rough client-side estimate
- `src/services/compact/autoCompact.ts:225` — actual token count used to trigger auto-compact

**Real vs Estimated Tokens:**

```typescript
// src/utils/tokens.ts
export function tokenCountWithEstimation(messages: Message[]): number
  // ~ 4:3 padding multiplier for client-side conservatism
  // NOT the true API count — overestimate by design
```

```typescript
// src/utils/tokens.ts
export function tokenCountFromLastAPIResponse(messages: AssistantMessage[]): number
  // Extract true token count from API response.usage.input_tokens
  // Called in compact.ts:629 AFTER API response lands
```

**Where Running Total Kept:**
- **Per-message-sequence:** `tokenCountWithEstimation(messagesForQuery)` computed freshly each iteration in `query.ts`
  - No persistent accumulator; each turn re-tallies from message array
  - Messages are immutable; only array grows

- **For autocompact decision:** `src/services/compact/autoCompact.ts:160–239`
  ```typescript
  export async function shouldAutoCompact(
    messages: Message[],
    model: string,
    querySource?: QuerySource,
    snipTokensFreed = 0,
  ): Promise<boolean> {
    const tokenCount = tokenCountWithEstimation(messages) - snipTokensFreed
    const threshold = getAutoCompactThreshold(model)
    return tokenCount >= threshold
  }
  ```

**Context Window Limit & Headroom:**

```typescript
// src/services/compact/autoCompact.ts:33–49
export function getEffectiveContextWindowSize(model: string): number {
  const reservedTokensForSummary = Math.min(
    getMaxOutputTokensForModel(model),
    MAX_OUTPUT_TOKENS_FOR_SUMMARY  // = 20_000 (p99.99 of summary output)
  )
  let contextWindow = getContextWindowForModel(model, getSdkBetas())
    // e.g., Sonnet 4 = 200k; Haiku = 200k (consistent across 4.5/4.6)
  return contextWindow - reservedTokensForSummary
}

// Actual autocompact threshold:
export function getAutoCompactThreshold(model: string): number {
  const effectiveContextWindow = getEffectiveContextWindowSize(model)
  return effectiveContextWindow - AUTOCOMPACT_BUFFER_TOKENS  // = 13_000
}
```

**Example Thresholds (Sonnet 4, 200k context):**
- Effective window: 200k − 20k = 180k
- Auto-compact threshold: 180k − 13k = 167k
- Hard blocking limit (for manual `/compact`): 180k − 3k = 177k

**Token Accounting Summary:**
| Metric | Source | Nature |
|---|---|---|
| Per-turn estimate | `tokenCountWithEstimation()` | Client-side, padded 4:3 |
| True count after API | `usage.input_tokens` from API response | Ground truth |
| Auto-compact trigger | Threshold comparison (167k) | Client-side pre-check |
| Post-compact size estimate | `roughTokenCountEstimationForMessages()` | Predict if autocompact will retrigger next turn |
| Headroom reserved | 20k output + 13k buffer = 33k | Safety margin for response generation |

---

## 2. AUTO-COMPACT THRESHOLD & TRIGGER

### 2.1 Exact Trigger Condition

**Location:** `src/services/compact/autoCompact.ts:160–239`

**Code:**
```typescript
export function calculateTokenWarningState(
  tokenUsage: number,
  model: string,
): {
  isAboveAutoCompactThreshold: boolean
  // ... others
} {
  const autoCompactThreshold = getAutoCompactThreshold(model)
  const { isAboveAutoCompactThreshold } = /* calculation */
  return { isAboveAutoCompactThreshold }
}

// TRIGGER:
// if (tokenUsage >= autoCompactThreshold) → fire autocompact
```

**Threshold Constants:**
```typescript
// src/services/compact/autoCompact.ts:62–65
export const AUTOCOMPACT_BUFFER_TOKENS = 13_000
export const WARNING_THRESHOLD_BUFFER_TOKENS = 20_000
export const ERROR_THRESHOLD_BUFFER_TOKENS = 20_000
export const MANUAL_COMPACT_BUFFER_TOKENS = 3_000
```

**As % of Context Window:**
- Auto-compact fires at ~93.5% of effective window (167k / 180k)
- Warning at ~88.9% (160k / 180k)
- Blocking (manual compact only) at ~98.3% (177k / 180k)

### 2.2 Who Calls Auto-Compact & When

**Caller:** `src/query.ts` main loop, **BEFORE** model call

```typescript
// src/query.ts line ~550 (not line-exact due to reconstruction)
for (let iteration = 0; iteration < MAX_ITERATIONS; iteration++) {
  // ... at iteration start, check if context is oversized
  if (shouldAutoCompact(messagesForQuery, model)) {
    const result = await deps.autocompact(messages, toolUseContext, ...)
    if (result.wasCompacted) {
      // Compaction succeeded: rebuild messagesForQuery, continue to next iteration
      state.messages = buildPostCompactMessages(result.compactionResult)
      continue  // Back to top of loop, re-check threshold
    }
  }
  
  // If no compaction needed or failed, proceed to API call
  for await (const message of deps.callModel({ messages: messagesForQuery, ... })) {
    // Streaming API response
  }
}
```

**Order in Turn:**
1. **Before** model call (proactive)
2. Called from `autoCompactIfNeeded()` in `src/services/compact/autoCompact.ts:241–351`
3. API call happens only if autocompact succeeds or threshold not hit

### 2.3 Consecutive Failures Handling

**Circuit Breaker:**
```typescript
// src/services/compact/autoCompact.ts:57–70
export type AutoCompactTrackingState = {
  compacted: boolean
  turnCounter: number
  turnId: string
  consecutiveFailures?: number  // Circuit breaker counter
}

const MAX_CONSECUTIVE_AUTOCOMPACT_FAILURES = 3

// In autoCompactIfNeeded():
if (tracking?.consecutiveFailures >= MAX_CONSECUTIVE_AUTOCOMPACT_FAILURES) {
  return { wasCompacted: false }  // Give up, stop retrying
}

// On failure:
const nextFailures = (tracking?.consecutiveFailures ?? 0) + 1
if (nextFailures >= MAX_CONSECUTIVE_AUTOCOMPACT_FAILURES) {
  logForDebugging(`autocompact: circuit breaker tripped after ${nextFailures}...`)
}
return { wasCompacted: false, consecutiveFailures: nextFailures }

// On success:
return { wasCompacted: true, consecutiveFailures: 0 }  // Reset
```

**Rationale (BQ 2026-03-10):**
- Sessions where context is irrecoverably over limit (e.g., single message > threshold) were hammering API with doomed compaction attempts
- Wasting ~250K API calls/day globally
- After 3 consecutive failures, stop trying and let user manually `/compact`

---

## 3. MICROCOMPACT (LIGHTWEIGHT, NO-MODEL)

### 3.1 What It Does

**Location:** `src/services/compact/microCompact.ts:253–530`

**Trigger:** On **every** message accumulation, **inline**, **before** API call

**Purpose:** Truncate overly-large tool results WITHOUT calling a summarization model

### 3.2 Size Threshold Per Tool Output

**Eligibility:**
```typescript
// src/services/compact/microCompact.ts:40–50
const COMPACTABLE_TOOLS = new Set<string>([
  FILE_READ_TOOL_NAME,
  ...SHELL_TOOL_NAMES,
  GREP_TOOL_NAME,
  GLOB_TOOL_NAME,
  WEB_SEARCH_TOOL_NAME,
  WEB_FETCH_TOOL_NAME,
  FILE_EDIT_TOOL_NAME,
  FILE_WRITE_TOOL_NAME,
])
```

**Ineligible:** tool_use blocks whose tool name is NOT in the set above
- (e.g., `BashTool`, `ReadTool` outputs: ineligible if not in list)

**Token-Level Strategy:**

Two paths:

**A) Cached Microcompact (Ant-only, cache editing via API):**
```typescript
// src/services/compact/microCompact.ts:276–286
if (feature('CACHED_MICROCOMPACT')) {
  if (mod.isCachedMicrocompactEnabled() &&
      mod.isModelSupportedForCacheEditing(model) &&
      isMainThreadSource(querySource)) {
    return await cachedMicrocompactPath(messages, querySource)
  }
}
```

**How it works:**
- Track tool_result IDs in global state (`cachedMCState`)
- Count-based trigger: delete oldest tool results when > threshold
- Build `cache_edits` block (API feature) to DELETE tool_results **without** invalidating cached prompt prefix
- **No** local message mutation
- API layer applies the deletion at request time
- Cost: ~0 tokens (cache_deletion is free, reuses warm prefix)

**B) Time-Based Microcompact (Gap-based, content clear):**
```typescript
// src/services/compact/microCompact.ts:412–530
export function evaluateTimeBasedTrigger(
  messages: Message[],
  querySource: QuerySource | undefined,
): { gapMinutes: number; config: TimeBasedMCConfig } | null {
  const config = getTimeBasedMCConfig()
  // config = { enabled, gapThresholdMinutes, keepRecent }
  const lastAssistant = messages.findLast(m => m.type === 'assistant')
  const gapMinutes = (Date.now() - lastAssistant.timestamp) / 60_000
  if (gapMinutes < config.gapThresholdMinutes) return null
  return { gapMinutes, config }
}

function maybeTimeBasedMicrocompact(messages, querySource): MicrocompactResult | null {
  const trigger = evaluateTimeBasedTrigger(messages, querySource)
  if (!trigger) return null
  
  const compactableIds = collectCompactableToolIds(messages)
  const keepRecent = Math.max(1, config.keepRecent)  // e.g., 3
  const keepSet = new Set(compactableIds.slice(-keepRecent))
  const clearSet = new Set(compactableIds.filter(id => !keepSet.has(id)))
  
  // MUTATE: replace cleared tool_result.content with TIME_BASED_MC_CLEARED_MESSAGE
  return { messages: result }  // Mutated messages
}
```

**Time-Based Config (GrowthBook):**
- `gapThresholdMinutes` — e.g., 30 min since last assistant message → cache is cold
- `keepRecent` — e.g., 3 most recent tool results → keep them, clear rest
- **Action:** Content-clear (not delete) all but last N tool results when gap > threshold

**Difference from Full Compaction:**

| Aspect | Microcompact | Full Compaction |
|---|---|---|
| **Model call** | No | Yes (Haiku) |
| **Output** | Tool-result truncation only | Summary + re-attached snapshot |
| **Time** | ~10ms | ~1–3s |
| **Context loss** | Tool detail | Entire message history |
| **Token cost** | 0 (or cache_edit overhead) | ~1k–10k + summary output |
| **When** | Every turn (eager) | Only when autocompact threshold hit |

### 3.3 Microcompact vs Autocompact in Timeline

```
┌─ Message Accumulation
│  └─ microcompactMessages() → time-based or cached-MC
│     └─ Yields: MicrocompactResult { messages (possibly truncated) }
│
├─ Pre-API Context Check
│  └─ shouldAutoCompact(messages) → bool
│     └─ if true: autoCompactIfNeeded()
│        ├─ trySessionMemoryCompaction() (cheap, reuse old summaries)
│        └─ compactConversation() (full, Haiku API call)
│
└─ API Call
   └─ callModel({ messages, ... })
```

**Key:** microcompact runs every turn at message-building time; autocompact runs conditionally (pre-API) only if token threshold exceeded.

---

## 4. FULL COMPACTION ALGORITHM

### 4.1 Summarization Prompt Template

**Location:** `src/services/compact/prompt.ts:1–200`

**No-Tools Preamble (Critical):**
```typescript
const NO_TOOLS_PREAMBLE = `CRITICAL: Respond with TEXT ONLY. Do NOT call any tools.
- Do NOT use Read, Bash, Grep, Glob, Edit, Write, or ANY other tool.
- You already have all the context you need in the conversation above.
- Tool calls will be REJECTED and will waste your only turn — you will fail the task.
- Your entire response must be plain text: an <analysis> block followed by a <summary> block.
`
```

**Base Compact Prompt:**
```typescript
const BASE_COMPACT_PROMPT = `Your task is to create a detailed summary of the conversation so far, 
paying close attention to the user's explicit requests and your previous actions.
This summary should be thorough in capturing technical details, code patterns, and architectural decisions 
that would be essential for continuing development work without losing context.

[Detailed Analysis Instructions omitted for brevity]

Your summary should include the following sections:

1. Primary Request and Intent: Capture all of the user's explicit requests and intents in detail
2. Key Technical Concepts: List all important technical concepts, technologies, and frameworks discussed.
3. Files and Code Sections: Enumerate specific files and code sections examined, modified, or created. 
   Pay special attention to the most recent messages and include full code snippets where applicable...
4. Errors and fixes: List all errors that you ran into, and how you fixed them...
5. Problem Solving: Document problems solved and any ongoing troubleshooting efforts.
6. All user messages: List ALL user messages that are not tool results...
7. Pending Tasks: Outline any pending tasks that you have explicitly been asked to work on.
8. Current Work: Describe in detail precisely what was being worked on immediately before this summary request...
9. Optional Next Step: List the next step...

Here's an example of how your output should be structured:

<example>
<analysis>
[Your thought process, ensuring all points are covered thoroughly and accurately]
</analysis>

<summary>
1. Primary Request and Intent:
   [Detailed description]
... [8 more sections] ...
</summary>
</example>
`
```

**Partial Compact Prompt:**
- Similar structure, scoped to "recent messages only"
- `DETAILED_ANALYSIS_INSTRUCTION_PARTIAL` variant

### 4.2 Which Model

```typescript
// src/services/compact/compact.ts (compactConversation function)
// Calls: queryModelWithStreaming(...) with no explicit model param
// → Defaults to main loop model (typically Haiku for speed)
```

**Reasoning:** Haiku is fast (~1–2s) and cheap; summary generation doesn't require Sonnet's reasoning.

### 4.3 What's Kept Verbatim

**Messages Kept AFTER Boundary:**
```typescript
// src/services/compact/compact.ts:330–338
export function buildPostCompactMessages(result: CompactionResult): Message[] {
  return [
    result.boundaryMarker,
    ...result.summaryMessages,
    ...(result.messagesToKeep ?? []),   // ← KEPT VERBATIM (recent context)
    ...result.attachments,
    ...result.hookResults,
  ]
}
```

**Keep Count (for suffix-preserving / full compact):**
- **User-configurable** via compact prompt, but typically default behavior:
  - Keep all messages AFTER a certain cutoff (e.g., last N exchanges)
  - Or: keep none (pure summarization; summary sits immediately after boundary)

**Reactive Compact (post-API 413) variant:**
```typescript
// src/services/compact/reactiveCompact.ts (not shown in detail, but referenced)
// Two modes:
// 1. suffix-preserving: keep recent messages AFTER summary
// 2. prefix-preserving: keep old messages BEFORE summary, summarize middle
```

### 4.4 What Is Dropped

**Full Compaction Drops:**
- **All** assistant messages (except kept suffix)
- **All** user messages (except kept suffix)
- Tool results (replaced by summary)
- Progress messages
- Skill discovery/listing attachments (re-injected post-compact)

**Explicitly Re-Appended:**
```typescript
// src/services/compact/compact.ts:516–585
// Pre-compact file read cache snapshot
const preCompactReadFileState = cacheToObject(context.readFileState)

// Post-compact attachments:
const fileAttachments = await createPostCompactFileAttachments(
  preCompactReadFileState,  // ← File state snapshot (up to 5 files, 5k tok ea)
  context,
  POST_COMPACT_MAX_FILES_TO_RESTORE  // = 5
)

const planAttachment = createPlanAttachmentIfNeeded(context.agentId)
const skillAttachment = createSkillAttachmentIfNeeded(context.agentId)

// Tool / agent / MCP delta:
getDeferredToolsDeltaAttachment(...)  // What tools are available
getAgentListingDeltaAttachment(...)   // Sub-agents
getMcpInstructionsDeltaAttachment(...) // MCP server instructions
```

**Post-Compact Re-Injection:**
```typescript
// src/services/compact/compact.ts:518–522
// NOT re-injected:
// - sentSkillNames (full skill_listing is ~4k tokens, deemed low value)
// - Session metadata is re-appended to disk (sessionStorage.ts), not messages

// IS re-injected (in attachments):
// - File history snapshot (most-recently-read files)
// - Plan mode flag (if active)
// - Invoked skills (if used in session)
// - Full tool + agent + MCP listing (for next turn)
```

### 4.5 Full Compaction Call Flow

```typescript
// src/services/compact/compact.ts:387–763
export async function compactConversation(
  messages: Message[],
  context: ToolUseContext,
  cacheSafeParams: CacheSafeParams,
  suppressFollowUpQuestions: boolean,
  customInstructions?: string,
  isAutoCompact: boolean = false,
  recompactionInfo?: RecompactionInfo,
): Promise<CompactionResult> {

  // 1. Pre-compact hooks
  const hookResult = await executePreCompactHooks(...)
  customInstructions = mergeHookInstructions(customInstructions, hookResult.newCustomInstructions)

  // 2. Strip images (they bloat the compact request itself)
  const messagesToSummarize = stripImagesFromMessages(messages)
  const messagesToSummarize = stripReinjectedAttachments(messagesToSummarize)

  // 3. Call Haiku with summary prompt (retrying if it hits prompt-too-long)
  let messagesToSummarize = messages
  for (;;) {
    summaryResponse = await streamCompactSummary({
      messages: messagesToSummarize,
      summaryRequest: createUserMessage({ content: getCompactPrompt(...) }),
      appState, context, cacheSafeParams,
    })
    summary = getAssistantMessageText(summaryResponse)
    
    // If compact request itself hits prompt-too-long (rare):
    if (summary?.startsWith(PROMPT_TOO_LONG_ERROR_MESSAGE)) {
      messagesToSummarize = truncateHeadForPTLRetry(messagesToSummarize, summaryResponse)
      if (!messagesToSummarize) throw new Error("Conversation too long...")
      continue  // Retry with older messages dropped
    }
    break
  }

  // 4. Clear read file cache, prepare post-compact attachments
  context.readFileState.clear()
  const preCompactReadFileState = cacheToObject(...)  // Snapshot BEFORE clearing
  const fileAttachments = await createPostCompactFileAttachments(...)
  const planAttachment = createPlanAttachmentIfNeeded(...)
  const skillAttachment = createSkillAttachmentIfNeeded(...)
  const hookMessages = await processSessionStartHooks('compact', ...)

  // 5. Create boundary marker and summary message
  const boundaryMarker = createCompactBoundaryMessage(
    isAutoCompact ? 'auto' : 'manual',
    preCompactTokenCount ?? 0,
    messages.at(-1)?.uuid,
  )
  const summaryMessages: UserMessage[] = [
    createUserMessage({
      content: getCompactUserSummaryMessage(summary, suppressFollowUpQuestions, transcriptPath),
      isCompactSummary: true,
      isVisibleInTranscriptOnly: true,
    }),
  ]

  // 6. Post-compact hooks
  const postCompactHookResult = await executePostCompactHooks(...)

  // 7. Return result
  return {
    boundaryMarker,
    summaryMessages,
    attachments: postCompactFileAttachments,
    hookResults: hookMessages,
    userDisplayMessage: combinedUserDisplayMessage,
    preCompactTokenCount,
    postCompactTokenCount: compactionCallTotalTokens,
    truePostCompactTokenCount,  // estimate of post-compact size
    compactionUsage,  // API usage from Haiku call
  }
}
```

---

## 5. COMPACT BOUNDARY & RESUME INTERACTION

### 5.1 Boundary Marker Representation

**Type:**
```typescript
// src/types/message.ts
type SystemCompactBoundaryMessage = SystemMessage & {
  type: 'system'
  subtype: 'compact_boundary'
  compactMetadata: {
    type: 'auto' | 'manual'
    preCompactTokenCount: number
    lastMessageBeforeCompactUuid: UUID | undefined
    preservedSegment?: {
      headUuid: UUID
      anchorUuid: UUID
      tailUuid: UUID
    }
    preCompactDiscoveredTools?: string[]
  }
}
```

**Creation:**
```typescript
// src/utils/messages.ts (inferred from compact.ts usage)
function createCompactBoundaryMessage(
  type: 'auto' | 'manual',
  preCompactTokenCount: number,
  lastMessageBeforeCompactUuid: UUID | undefined,
): SystemCompactBoundaryMessage {
  return {
    type: 'system',
    subtype: 'compact_boundary',
    content: `[Compact boundary - conversation summarized]`,
    compactMetadata: {
      type,
      preCompactTokenCount,
      lastMessageBeforeCompactUuid,
      // ... others set later
    },
    // ... standard message fields (uuid, timestamp)
  }
}
```

### 5.2 Persistence

**Disk:**
- Boundary marker is a regular `SystemMessage` in the transcript file
- Stored alongside all other messages in session storage (e.g., `~/.claude/history.jsonl`)
- Not special-cased for persistence; survives session reload

**Memory:**
- Post-compaction, `state.messages` array contains the boundary marker
  - It sits at index 0 after buildPostCompactMessages
- Next query iteration sees it in the message stream

### 5.3 Resume / Replay Logic

**Finding Boundary:**
```typescript
// src/utils/messages.ts (referenced in compact.ts + query.ts)
function isCompactBoundaryMessage(msg: Message): boolean {
  return msg.type === 'system' && msg.subtype === 'compact_boundary'
}

function findLastCompactBoundaryIndex(messages: Message[]): number {
  for (let i = messages.length - 1; i >= 0; i--) {
    if (isCompactBoundaryMessage(messages[i])) return i
  }
  return -1
}

export function getMessagesAfterCompactBoundary(messages: Message[]): Message[] {
  const boundaryIndex = findLastCompactBoundaryIndex(messages)
  if (boundaryIndex === -1) return messages
  return messages.slice(boundaryIndex)  // Include boundary marker itself
}
```

**Replay / Resume Workflow:**

1. **At session resume/reload:**
   - Transcript is loaded from disk
   - If it contains a compact boundary, the loader preserves it

2. **Next query iteration:**
   - Main loop receives full message history
   - `shouldAutoCompact()` checks `getMessagesAfterCompactBoundary()`
   - For token estimation, the full history is used (but only history post-boundary gets context updates)

3. **Preserved Segment Re-linking:**
   ```typescript
   // src/services/compact/compact.ts:349–367
   export function annotateBoundaryWithPreservedSegment(
     boundary: SystemCompactBoundaryMessage,
     anchorUuid: UUID,
     messagesToKeep: readonly Message[] | undefined,
   ): SystemCompactBoundaryMessage {
     const keep = messagesToKeep ?? []
     if (keep.length === 0) return boundary
     return {
       ...boundary,
       compactMetadata: {
         ...boundary.compactMetadata,
         preservedSegment: {
           headUuid: keep[0]!.uuid,
           anchorUuid,
           tailUuid: keep.at(-1)!.uuid,
         },
       },
     }
   }
   ```

   - **Suffix-preserving compact:** boundary → summaryMessages → messagesToKeep
   - **Prefix-preserving compact:** oldMessages → boundary → summarizedMiddle → keptRecent
   - Loader uses `preservedSegment` metadata to patch parent/child pointers for cache-key recomputation

---

## 6. PROMPT CACHING STRATEGY

### 6.1 Cache Control Breakpoints

**Current Implementation Status:**
- Cache control is set at the **forked-agent level** only (for memory extraction, agent summary)
- Main loop (`query.ts`) does NOT set explicit `cache_control` on system prompt or tools

**Location of Cache Usage:**
```typescript
// src/services/compact/autoCompact.ts:435–438
const promptCacheSharingEnabled = getFeatureValue_CACHED_MAY_BE_STALE(
  'tengu_compact_cache_prefix',
  true,  // Default: true
)

// When compaction calls a forked agent (Haiku summary):
// The forked agent REUSES the main thread's prompt cache
// by passing identical system prompt + tools + model
```

**Forked Agent Cache Sharing:**
```typescript
// src/services/extractMemories/extractMemories.ts (line ~1–30)
// AND
// src/services/AgentSummary/agentSummary.ts (line ~92–109)

// Both use:
const result = await runForkedAgent({
  promptMessages: [...],
  cacheSafeParams: forkParams,  // ← Shares parent's system prompt, tools, model
  canUseTool: async () => ({ behavior: 'deny' }),
  querySource: 'compact',  // or 'session_memory'
  // Note: NO maxOutputTokens override — cache key match requires identical budget_tokens
})
```

### 6.2 Cost Optimization via Cache Sharing

**Key Insight:**
- Forked agents (compact, memory extraction, agent summary) share the **parent thread's cached prefix**
- This means the Haiku summary call gets `cache_read_input_tokens` instead of `cache_creation_input_tokens`
- Cost ratio: ~0.1x (reads are 1/10 the cost of creation)

**Experiment Results (Jan 2026, CC source):**
```
Prompt cache sharing DISABLED:
  - 98% cache miss on forked agents
  - Cost: ~0.76% of fleet cache_creation
  - Concentrated in ephemeral envs (CCR/GHA/SDK) with cold GB cache

With sharing ENABLED (default):
  - Cost is nearly free (cache reads subsidize creation)
```

### 6.3 Where Cache Control Would Go

**NOT CURRENTLY SET IN CC**, but the design allows for it:

```typescript
// Hypothetical: full-prefix cache_control (not in CC 2.1.88)
messages: [
  {
    type: 'text',
    text: '... full system prompt ...',
    cache_control: { type: 'ephemeral' }  // ← Save this prefix
  },
  ...tools...
  ...history...
  {
    type: 'text',
    text: '... most recent user turn ...'  // ← No cache_control; always fresh
  },
]
```

**Why Not Set Now:**
- CC relies on **replay of full history** every turn (no persistent memory on API side)
- Setting cache_control would fragment the prompt into multiple segments
- Complexity of managing which segment is "hot" (recent) vs "cold" (prefix) not yet justified
- Microcompact + time-based eviction already achieves ~80% reduction in context size without cache complexity

---

## 7. MEMORY VS CONTEXT

### 7.1 Memory Extraction (Durable, Cross-Session)

**Location:** `src/services/extractMemories/extractMemories.ts`

**When Runs:**
- At **end of each complete query loop** (model produced final response, no more tool calls)
- Via `handleStopHooks()` in `stopHooks.ts`

**What It Does:**
```typescript
// Extract high-value facts from transcript and write to ~/.claude/projects/<path>/memory/
// Re-usable summaries that persist across sessions
```

**Scope:**
- Looks at entire session transcript
- Identifies facts, patterns, code snippets worth remembering
- Writes to disk in `~/.claude/projects/<path>/memory/`
- Survives session end; re-loaded next session

**Forked Agent Usage:**
```typescript
// src/services/extractMemories/extractMemories.ts:~200–300
const result = await runForkedAgent({
  promptMessages: [ /* extraction prompt */ ],
  cacheSafeParams,  // Uses parent thread's prompt cache
  canUseTool,
  querySource: 'extract_memories',
  // ...
})
```

**Cost:** ~Haiku token cost, but only runs once per complete session

### 7.2 Agent Summary (Ephemeral, In-Session UI)

**Location:** `src/services/AgentSummary/agentSummary.ts`

**When Runs:**
- Periodically (~every 30s) for sub-agents in **coordinator mode**
- Updates UI with 3–5 word progress summary

**What It Does:**
```typescript
// Sample output: "Reading runAgent.ts", "Fixing null check in validate.ts"
// Not saved to disk; purely for UI display
```

**Scope:**
- Sub-agent's transcript only
- Time-based trigger (not completion-based)
- No cross-session persistence

### 7.3 In-Window Compaction (Temporary, This Session)

**Location:** `src/services/compact/compact.ts`

**When Runs:**
- When **auto-compact threshold** exceeded (167k tokens)
- Or **manually** via `/compact` command
- Or **reactively** after API returns 413 (prompt-too-long)

**What It Does:**
```typescript
// Summarize history, keep recent context
// BOUNDARY MARKER inserted; history replaced post-summary
```

**Scope:**
- Session-local; affects only current conversation's message array
- Survives session reload (boundary is on disk)
- **Does NOT persist** to memory files (that's extractMemories' job)

### 7.4 Comparison Matrix

| Aspect | Memory Extraction | In-Window Compact | Agent Summary |
|---|---|---|---|
| **Trigger** | End of query (model idle) | Token threshold or manual | Time interval (30s) |
| **Scope** | Full session → disk | Session message array | Sub-agent transcript |
| **Re-Use** | Cross-session (next project) | Single session only | UI display only |
| **Model** | Haiku fork | Haiku fork | Haiku fork |
| **Storage** | Disk files (`~/.claude/memory/`) | Message array (session) | UI state (RAM) |
| **Cost** | ~1–2k tokens, once per session | ~1–10k tokens, on demand | ~100–200 tokens, every 30s |

### 7.5 How Each Re-Enters the Prompt

**Memory Extraction → Next Session:**
```typescript
// At session start (in init or query-preamble):
// If memory files exist for this project, they're read and prepended to system prompt
// as "project context" or "known facts"
```

**In-Window Compact → Current Session:**
```typescript
// src/services/compact/compact.ts:330–338
export function buildPostCompactMessages(result: CompactionResult): Message[] {
  return [
    result.boundaryMarker,        // ← Marks what was summarized
    ...result.summaryMessages,    // ← The summary (single user message with text summary)
    ...result.attachments,        // ← File snapshots, tool listing, etc.
    ...result.hookResults,        // ← Session start hook outputs (new memories from hooks?)
  ]
}
// Next query loop sees this in messages array; summary is part of context
```

**Agent Summary → UI:**
```typescript
// src/services/AgentSummary/agentSummary.ts:140
updateAgentSummary(taskId, summaryText, setAppState)
// Updates component state; re-rendered in UI as "Agent running: <summary>"
```

---

## 8. PORT SPEC: MOVING TO CODE SCALPEL pkg/agent (Go)

### Phase 1: Token-Budget Windowing (Cheap, Immediate)

**Goal:** Prevent OOM and timeout when replaying long history every turn; do NOT run compaction model yet.

**Scope:** `pkg/agent/loop.go` or new `pkg/agent/contextmanager/budget.go`

**Implementation:**

```go
package contextmanager

import (
  "context"
  "fmt"
)

// TokenBudget tracks per-turn token consumption and decides continuation.
type TokenBudget struct {
  // Config (immutable per query)
  ContextLimit          int  // e.g., 180,000 (effective window)
  AutoCompactThreshold  int  // e.g., 167,000 (180k - 13k)
  ReservedForOutput     int  // e.g., 20,000
  BufferTokens          int  // e.g., 13,000

  // State (per-turn)
  currentTokenCount     int
  continuationCount     int
  lastDeltaTokens       int
  lastGlobalTurnTokens  int
  startedAt             time.Time
}

// NewTokenBudget creates budget tracker for a session.
func NewTokenBudget(contextLimit int) *TokenBudget {
  effectiveWindow := contextLimit - 20_000  // reserved for output
  return &TokenBudget{
    ContextLimit:         contextLimit,
    AutoCompactThreshold: effectiveWindow - 13_000,  // buffer
    ReservedForOutput:    20_000,
    BufferTokens:         13_000,
    startedAt:            time.Now(),
  }
}

// EstimateTokens computes rough token count for messages (4:3 padding).
func (tb *TokenBudget) EstimateTokens(messages []Message) int {
  var total int
  for _, msg := range messages {
    // Text: ~4 chars = 1 token
    // Tool result: length-based + 2000 per image
    // Conservative 4:3 padding
    total += len(msg.String()) / 3 // rough: 4 chars = 1 token, then * 4/3
  }
  return int(float64(total) * 4.0 / 3.0)
}

// CheckAutoCompactThreshold returns true if tokens >= threshold.
func (tb *TokenBudget) CheckAutoCompactThreshold(estimatedTokens int) bool {
  return estimatedTokens >= tb.AutoCompactThreshold
}

// CheckBlockingLimit returns true if tokens >= effective window - manual buffer.
func (tb *TokenBudget) CheckBlockingLimit(estimatedTokens int) bool {
  blockingLimit := tb.ContextLimit - tb.ReservedForOutput - 3_000  // manual compact buffer
  return estimatedTokens >= blockingLimit
}

// TruncateToWindow drops oldest messages if over limit (windowing, not compaction).
// Keeps last N user/assistant pairs that fit under threshold.
func (tb *TokenBudget) TruncateToWindow(messages []Message) []Message {
  tb.currentTokenCount = tb.EstimateTokens(messages)
  if tb.currentTokenCount < tb.AutoCompactThreshold {
    return messages  // No truncation needed
  }

  // Naïve strategy: drop oldest messages until under threshold
  // (Better: drop oldest "API round", preserving conversation coherence)
  result := make([]Message, 0, len(messages))
  tokens := 0
  for i := len(messages) - 1; i >= 0; i-- {
    msgTokens := tb.EstimateTokens([]Message{messages[i]})
    if tokens+msgTokens > tb.AutoCompactThreshold {
      break  // Stop here; rest are dropped
    }
    tokens += msgTokens
    result = append([]Message{messages[i]}, result...)
  }

  if len(result) == 0 {
    // Fallback: keep last message only (degenerate but safe)
    result = messages[len(messages)-1:]
  }

  return result
}

// Cost: O(n) where n = message count
```

**Where It Plugs In:**

```go
// pkg/agent/loop.go
func (engine *Engine) ExecuteQuery(ctx context.Context, params *QueryParams) error {
  budget := contextmanager.NewTokenBudget(params.ContextLimit)

  for turn := 0; turn < MaxTurns; turn++ {
    // 1. Build message context
    messages := engine.buildMessagesForQuery(turn)

    // 2. Check token budget
    tokens := budget.EstimateTokens(messages)
    if budget.CheckBlockingLimit(tokens) {
      return fmt.Errorf("context blocking limit: %d / %d", tokens, budget.ContextLimit)
    }

    // 3. (OPTIONAL, Phase 1) Windowing: drop oldest if still over threshold
    messages = budget.TruncateToWindow(messages)

    // 4. Call model
    response, err := engine.callModel(ctx, messages)
    if err != nil {
      return err
    }

    // 5. Process response, append to messages
    engine.appendMessages(response)
  }

  return nil
}
```

**Storage:** Message array in memory; token counts computed on-the-fly. No persistent state needed yet.

---

### Phase 2: Full Compaction (With Summarization Model)

**Goal:** Replace history with AI-generated summary when token budget exceeded. Enable long sessions.

**Scope:** `pkg/agent/contextmanager/compact.go` + `pkg/agent/contextmanager/summary.go`

**Key Data Structures:**

```go
package contextmanager

// CompactionBoundary marks where history was summarized.
type CompactionBoundary struct {
  Type                    string    // "auto" or "manual"
  PreCompactTokenCount    int
  LastMessageBeforeUUID   string
  PreservedSegment        *SegmentMarker
  PreCompactDiscoveredTools []string
}

type SegmentMarker struct {
  HeadUUID   string
  AnchorUUID string
  TailUUID   string
}

// CompactionResult encodes the output of summarization.
type CompactionResult struct {
  Boundary            *CompactionBoundary
  SummaryText         string
  SummaryMessage      *Message        // user message containing summary
  FileAttachments     []*Attachment   // file snapshots
  ToolListing         *Attachment     // available tools
  HookResults         []*Message      // from pre/post-compact hooks
  PostCompactMessages []*Message      // boundary + summary + attachments + hooks
  MetaMetrics         *CompactionMetrics
}

type CompactionMetrics struct {
  PreCompactTokens       int
  SummaryTokens          int
  PostCompactTokens      int  // estimate
  CompactionCallTokens   int  // actual API usage
  WillRetriggerNextTurn  bool
}

// Compactor orchestrates summarization.
type Compactor struct {
  modelClient ModelClient  // Interface to call Haiku
  toolRegistry ToolRegistry
  hookManager HookManager

  // Config
  summaryPromptTemplate string
  maxSummaryTokens      int
  maxOutputTokensForSummary int  // 20_000
}

// Compact summarizes history, returns post-compact messages.
func (c *Compactor) Compact(
  ctx context.Context,
  messages []*Message,
  metadata CompactionMetadata,  // From query loop (agentID, etc.)
  isAutoCompact bool,
) (*CompactionResult, error) {
  // 1. Pre-compact hooks
  hookResult := c.hookManager.ExecutePreCompactHooks(metadata)
  customInstructions := mergeInstructions(metadata.CustomInstructions, hookResult.Instructions)

  // 2. Strip images (bloats compact request)
  messagesToSummarize := stripImages(messages)
  messagesToSummarize = stripReinjectedAttachments(messagesToSummarize)

  // 3. Call Haiku with summary prompt
  summaryPrompt := c.buildSummaryPrompt(customInstructions)
  summaryResponse, err := c.callSummarizationModel(ctx, messagesToSummarize, summaryPrompt)
  if err != nil {
    // Retry logic: if model returns prompt-too-long, drop oldest messages and retry
    if isPromptTooLong(err) {
      messagesToSummarize = truncateHeadForRetry(messagesToSummarize)
      if len(messagesToSummarize) > 0 {
        summaryResponse, err = c.callSummarizationModel(ctx, messagesToSummarize, summaryPrompt)
      }
      if err != nil {
        return nil, fmt.Errorf("compact failed after retry: %w", err)
      }
    } else {
      return nil, err
    }
  }

  summaryText := extractTextFromResponse(summaryResponse)
  preCompactTokenCount := estimateTokens(messages)

  // 4. Snapshot file state before clearing
  preCompactFileState := c.toolRegistry.GetFileReadCache().Snapshot()
  c.toolRegistry.GetFileReadCache().Clear()

  // 5. Build post-compact attachments
  fileAttachments := createFileAttachments(preCompactFileState)
  toolAttachment := getDeferredToolsDelta(c.toolRegistry, []*Message{})
  agentAttachment := getAgentListingDelta(metadata.AgentContext, []*Message{})

  // 6. Create boundary marker
  boundary := &CompactionBoundary{
    Type:                  "auto",
    PreCompactTokenCount:  preCompactTokenCount,
    LastMessageBeforeUUID: messages[len(messages)-1].UUID,
  }

  // 7. Post-compact hooks
  postHookResult := c.hookManager.ExecutePostCompactHooks(summaryText)
  hookMessages := postHookResult.Messages

  // 8. Assemble result
  summaryMessage := &Message{
    Type: MessageTypeUser,
    Content: summaryText,
    Metadata: map[string]interface{}{
      "isCompactSummary": true,
    },
  }

  postCompactMessages := []*Message{
    &Message{Type: MessageTypeSystem, Content: "[Boundary marker]", Metadata: boundary},
    summaryMessage,
  }
  postCompactMessages = append(postCompactMessages, fileAttachments...)
  postCompactMessages = append(postCompactMessages, toolAttachment)
  postCompactMessages = append(postCompactMessages, agentAttachment)
  postCompactMessages = append(postCompactMessages, hookMessages...)

  truePostCompactTokens := estimateTokens(postCompactMessages)

  return &CompactionResult{
    Boundary:            boundary,
    SummaryText:         summaryText,
    SummaryMessage:      summaryMessage,
    FileAttachments:     fileAttachments,
    ToolListing:         toolAttachment,
    HookResults:         hookMessages,
    PostCompactMessages: postCompactMessages,
    MetaMetrics: &CompactionMetrics{
      PreCompactTokens:      preCompactTokenCount,
      SummaryTokens:         len(summaryText) / 4,
      PostCompactTokens:     truePostCompactTokens,
      CompactionCallTokens:  summaryResponse.Usage.InputTokens + summaryResponse.Usage.OutputTokens,
      WillRetriggerNextTurn: truePostCompactTokens >= budget.AutoCompactThreshold,
    },
  }, nil
}

// buildSummaryPrompt assembles the Haiku prompt with template + custom instructions.
func (c *Compactor) buildSummaryPrompt(customInstructions string) string {
  basePrompt := c.summaryPromptTemplate  // Embed the BASE_COMPACT_PROMPT from CC
  if customInstructions != "" {
    return basePrompt + "\n\nAdditional instructions:\n" + customInstructions
  }
  return basePrompt
}

// callSummarizationModel sends request to Haiku model.
// Signature:
// Input: messages (history), summaryPrompt (as user message)
// Output: response (assistant message with summary)
// Cost: ~1–2k tokens input, 100–500 tokens output
func (c *Compactor) callSummarizationModel(
  ctx context.Context,
  messages []*Message,
  prompt string,
) (*ModelResponse, error) {
  // Prepare API request
  req := &ModelRequest{
    Model:    "claude-haiku-4-5",  // Fast + cheap
    Messages: append(messages, &Message{Type: MessageTypeUser, Content: prompt}),
    MaxTokens: c.maxOutputTokensForSummary,  // 20_000
    // NO tools (tool calls rejected anyway)
  }

  // Call model
  resp, err := c.modelClient.CallModel(ctx, req)
  if err != nil {
    return nil, err
  }

  return resp, nil
}
```

**Integration into Main Loop:**

```go
// pkg/agent/loop.go
func (engine *Engine) ExecuteQuery(ctx context.Context, params *QueryParams) error {
  budget := contextmanager.NewTokenBudget(params.ContextLimit)
  compactor := contextmanager.NewCompactor(engine.modelClient, engine.toolRegistry)

  autoCompactTracking := &contextmanager.AutoCompactTracking{
    Compacted:          false,
    TurnCounter:        0,
    ConsecutiveFailures: 0,
  }

  for turn := 0; turn < MaxTurns; turn++ {
    messages := engine.buildMessagesForQuery(turn)
    tokens := budget.EstimateTokens(messages)

    // Check if compaction needed
    if budget.CheckAutoCompactThreshold(tokens) && autoCompactTracking.ConsecutiveFailures < 3 {
      compResult, err := compactor.Compact(ctx, messages, compactionMetadata, true)
      if err == nil {
        messages = compResult.PostCompactMessages
        autoCompactTracking.Compacted = true
        autoCompactTracking.ConsecutiveFailures = 0
        engine.YieldProgress("Compacted conversation")
      } else {
        autoCompactTracking.ConsecutiveFailures++
        if autoCompactTracking.ConsecutiveFailures >= 3 {
          return fmt.Errorf("autocompact failed 3 times: giving up")
        }
        // Continue without compaction (will trigger again next turn)
      }
    }

    // Call model
    response, err := engine.callModel(ctx, messages)
    if err != nil {
      return err
    }

    engine.appendMessages(response)
    autoCompactTracking.TurnCounter++
  }

  return nil
}
```

---

### Phase 3: Prompt Caching (Cost Optimization)

**Goal:** Avoid re-computing prefixes on API side; leverage multi-turn caching.

**Scope:** `pkg/agent/contextmanager/cache.go` + integration with `ModelClient.CallModel()`

**Implementation:**

```go
package contextmanager

// CacheStrategy controls how prompt caching is applied.
type CacheStrategy struct {
  // Segment 1: System prompt (stable across all turns)
  SystemPromptCacheControl *CacheControl

  // Segment 2: Tools + initial context (stable, but changes on tool discovery)
  ToolsSchemaCacheControl *CacheControl

  // Segment 3: History prefix (changes post-compaction; warm cache otherwise)
  HistoryPrefixCacheControl *CacheControl  // Set to nil if changing this turn

  // Segment 4: Most recent user/assistant pair (always fresh, no cache control)
  RecentContextNoCacheControl bool
}

type CacheControl struct {
  Type string  // "ephemeral"
}

// ApplyCacheControl modifies the API request to include cache_control breakpoints.
// Called just before sending request to API.
func (cs *CacheStrategy) ApplyCacheControl(req *ModelRequest) {
  if cs.SystemPromptCacheControl != nil {
    // req.Messages[0].CacheControl = cs.SystemPromptCacheControl
  }
  if cs.ToolsSchemaCacheControl != nil {
    // req.Messages[N].CacheControl = cs.ToolsSchemaCacheControl
  }
  // etc.
}

// UpdateCacheLineage tracks whether the cache is "warm" (prefix unchanged) or "cold" (will recompute).
func (cs *CacheStrategy) UpdateCacheLineage(compactionOccurred bool) {
  if compactionOccurred {
    // Compaction changes the history prefix → cache miss expected
    // Set HistoryPrefixCacheControl = nil so no cache_control is sent for it
    // (The API will recompute and create a new cache entry)
    cs.HistoryPrefixCacheControl = nil
  } else {
    // Cache is warm; ask API to use cached prefix (send cache_control: ephemeral on prior segment)
    cs.HistoryPrefixCacheControl = &CacheControl{Type: "ephemeral"}
  }
}

// Example model request shape:
type ModelRequest struct {
  Model    string
  Messages []*Message
  // ... other fields

  // When calling: set cache_control on specific message blocks
  // API automatically tracks cache_creation_input_tokens vs cache_read_input_tokens
}

// Cost benefit estimation:
// - Without caching: every 200k-context turn costs ~0.1 API credits (estimate)
// - With caching: 1st turn = full cost; turns 2–N = ~10% cost (reads are 1/10 creation)
// - For 100-turn session: ~10x cost reduction (10 + 90*0.1 vs 100)
```

**When Enabled:**
- Set `cache_control: { type: "ephemeral" }` on system prompt (stable)
- Set on tool schemas after discovery (stable until new tool loaded)
- Reset on compaction (boundary marker breaks cache lineage)
- Never set on recent context (must be fresh each turn)

**Data Flow:**

```
┌─ Start of turn
│  └─ Load all messages (history + recent)
│
├─ Determine cache strategy
│  └─ if compaction last turn: cache_lineage_broken = true
│  └─ else: cache_lineage_warm = true
│
├─ Build API request
│  ├─ Add system prompt (cache_control: ephemeral if warm)
│  ├─ Add tools (cache_control: ephemeral if warm AND tools unchanged)
│  ├─ Add history (cache_control: ephemeral if warm AND no compaction)
│  └─ Add recent (no cache_control; always fresh)
│
└─ Send to API
   └─ API returns cache_creation_input_tokens or cache_read_input_tokens in usage
      └─ If reads >> creations: cache is hot ✓
      └─ If creations high: cache was broken or new request segment ✓
```

---

## SUMMARY: PHASED PORT ROADMAP

| Phase | Component | Effort | Impact | Dependencies |
|---|---|---|---|---|
| **1** | Token-budget windowing + truncation | 1 week | Prevent OOM; ~2x context extension | None |
| **2** | Full compaction (Haiku summarization) | 2 weeks | Support 1000+ turn sessions | Phase 1 + ModelClient + HookManager |
| **3** | Prompt caching (API integration) | 1 week | ~10x cost reduction on long sessions | Phase 1 + 2 + ModelClient cache fields |

---

## Key Takeaways for Implementation

1. **Token Estimation:**
   - Use rough 4:3 padding (conservative)
   - Refresh estimate every turn; no persistent accumulator
   - True count comes from API response (post-fact)

2. **Auto-Compaction Trigger:**
   - Single threshold: token_count >= (context_limit - 33k) — NO loops, NO complex state
   - Fire at ~93% window; 3-turn failure circuit breaker
   - Always happens PRE-model-call (proactive)

3. **Microcompact (Time-based):**
   - Every turn: check if gap since last assistant > 30min
   - If yes: truncate old tool results in-place (no model)
   - Complements autocompact; not a replacement

4. **Full Compaction (Haiku call):**
   - Strict prompt template (NO_TOOLS_PREAMBLE, 9 sections)
   - Model must output `<analysis>` + `<summary>` (formatCompactSummary() strips analysis)
   - Re-attach: boundary marker, file snapshots, tool listing, hook outputs
   - Cost ~2–5k tokens; runs ~every 100–300 turns (depending on user activity)

5. **Memory vs Context:**
   - **Memory (durable):** extractMemories runs at session END; persists to disk for next project
   - **Compact (temporary):** boundary + summary inserted into message array; stays for session life
   - **AgentSummary (UI):** ephemeral, 30s ticker, forked agent, for sub-agent progress display

6. **Prompt Caching (Phase 3):**
   - Set `cache_control: ephemeral` on system prompt + tools (stable segments)
   - Reset after compaction (boundary breaks cache lineage)
   - Forked agents (summary, extraction) reuse parent's cache by matching system prompt + tools
   - Cost: 0.1x on reads vs creation; ideal for multi-turn

---

**End of Port Spec**
