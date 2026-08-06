import type { ModuleRuntime } from '@/platform/modules/runtime-types'

// S2b 只有 owner 货架与详情页；Studio / Market 行为分别留给 S4 / S6。
export const paradigmsRuntime = {
    moduleId: 'paradigms',
} satisfies ModuleRuntime
