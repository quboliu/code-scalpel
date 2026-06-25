// 统一任务模型 — 把分析 jobs / 生成 runs / agent sessions / profile-card jobs /
// 前端 QA 任务归一化到同一形状，供「任务中心」总览与全部任务视图共用。

export type TaskKind = 'analysis' | 'generation' | 'agent' | 'profile-card' | 'routine' | 'qa'

// 归一化后的状态，跨来源统一为这几类，便于统一筛选与配色。
export type NormalizedStatus =
    | 'running'
    | 'pending'
    | 'success'
    | 'failed'
    | 'cancelled'
    | 'stalled'
    | 'unknown'

export interface UnifiedTaskMeta {
    label: string
    value: string
}

export interface UnifiedTask {
    kind: TaskKind
    id: string
    projectId?: string
    projectName?: string
    /** 归一化状态，用于筛选与配色 */
    status: NormalizedStatus
    /** 来源原始状态字符串，用于展示 */
    rawStatus: string
    progress?: number
    language?: string
    /** ISO 时间串（后端来源）或由 createdAtMs 派生 */
    createdAt?: string
    /** 毫秒时间戳，用于排序与耗时计算 */
    createdAtMs?: number
    /** kind 专属附加信息，展示在行内 */
    meta: UnifiedTaskMeta[]
    /** 点击跳转的明细地址 */
    detailHref?: string
    /** 是否可停止 */
    canStop: boolean
    /** agent / qa 的实时流提示 */
    live?: { tool?: string | null; text?: string }
}

export const TASK_KINDS: TaskKind[] = [
    'analysis',
    'generation',
    'agent',
    'profile-card',
    'routine',
    'qa',
]

const RUNNING_RAW = new Set(['running', 'processing', 'in_progress', 'active'])
const PENDING_RAW = new Set(['pending', 'queued', 'waiting'])
const SUCCESS_RAW = new Set(['success', 'succeeded', 'completed', 'done'])
const FAILED_RAW = new Set(['failed', 'error', 'timeout'])
const CANCELLED_RAW = new Set(['cancelled', 'canceled', 'aborted'])

export function normalizeStatus(raw: string | undefined, isStale = false): NormalizedStatus {
    if (isStale) return 'stalled'
    const s = (raw ?? '').toLowerCase()
    if (RUNNING_RAW.has(s)) return 'running'
    if (PENDING_RAW.has(s)) return 'pending'
    if (SUCCESS_RAW.has(s)) return 'success'
    if (FAILED_RAW.has(s)) return 'failed'
    if (CANCELLED_RAW.has(s)) return 'cancelled'
    if (s === 'relayed') return 'success'
    return 'unknown'
}

export function isActiveStatus(s: NormalizedStatus): boolean {
    return s === 'running' || s === 'pending'
}

// 归一化状态 → 统一配色（含浅/深色 token 友好的 tailwind 类）
export function statusTone(status: NormalizedStatus): string {
    switch (status) {
        case 'running':
            return 'bg-cyan-100 text-cyan-700 dark:bg-cyan-500/15 dark:text-cyan-300'
        case 'pending':
            return 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300'
        case 'success':
            return 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
        case 'failed':
            return 'bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300'
        case 'cancelled':
            return 'bg-slate-200 text-slate-700 dark:bg-slate-500/20 dark:text-slate-300'
        case 'stalled':
            return 'bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300'
        default:
            return 'bg-muted text-muted-foreground'
    }
}
