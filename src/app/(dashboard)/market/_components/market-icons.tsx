import { ClipboardList, Clock3, History, Tag as TagIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import type { MarketAssetKind, MarketAssetSort } from '@/lib/api'
import { getLucideIcon } from '@/platform/modules/lucide-icon'
import { marketKindContribution } from './market-model'

export const SORT_OPTIONS: Array<{ value: MarketAssetSort; labelKey: string; icon: ReactNode }> = [
    { value: 'updated_at', labelKey: 'market.assets.sort.updated', icon: <History className="h-3.5 w-3.5" /> },
    { value: 'created_at', labelKey: 'market.assets.sort.created', icon: <Clock3 className="h-3.5 w-3.5" /> },
    { value: 'name', labelKey: 'market.assets.sort.name', icon: <TagIcon className="h-3.5 w-3.5" /> },
]

export function marketKindIcon(kind: MarketAssetKind, iconName?: string) {
    const contribution = marketKindContribution(kind)
    const Icon = getLucideIcon(iconName ?? contribution?.iconName, ClipboardList)
    return <Icon className="h-3.5 w-3.5" />
}
