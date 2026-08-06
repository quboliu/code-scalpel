import { Check, ChevronDown } from 'lucide-react'
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import { SORT_OPTIONS } from './market-icons'
import type { MarketAssetsState } from './use-market-assets'

/* 次级筛选行（hero 下方）：引擎 pills（按需出现）＋标签输入＋排序。
   主搜索与类型 pills 在 hero 区（page.tsx），左侧筛选栏已撤。 */

export function MarketToolbar({ market }: { market: MarketAssetsState }) {
    const { t, zh, showEngineFilter, engineOptions, engineFilter, setEngineFilter, tagFilter, setTagFilter, sort, setSort, currentSort } = market

    return (
        <div className="flex flex-wrap items-center gap-2.5">
            {showEngineFilter && (
                <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                    <EnginePill
                        label={t('market.assets.engineAll')}
                        selected={engineFilter === ''}
                        onClick={() => setEngineFilter('')}
                    />
                    {engineOptions.map((engine) => (
                        <EnginePill
                            key={engine}
                            label={engine}
                            selected={engineFilter === engine}
                            onClick={() => setEngineFilter(engineFilter === engine ? '' : engine)}
                        />
                    ))}
                </div>
            )}

            <div className="ml-auto flex shrink-0 items-center gap-2">
                <input
                    type="text"
                    value={tagFilter}
                    onChange={(event) => setTagFilter(event.target.value)}
                    aria-label={t(market.tagLabelKey)}
                    placeholder={zh ? '按标签过滤…' : 'Filter by tag…'}
                    className="h-8 w-36 rounded-full border border-gray-200 bg-gray-50/70 px-3 text-[12px] text-foreground outline-none transition-colors placeholder:text-gray-400 focus:border-gray-300 focus:bg-white focus:ring-2 focus:ring-gray-950/5 dark:border-gray-800 dark:bg-gray-900"
                />

                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <button
                            type="button"
                            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-gray-200 px-3 text-[12px] text-gray-500 transition-colors hover:border-gray-300 hover:text-gray-950 dark:border-gray-800 dark:text-gray-400 dark:hover:text-gray-100"
                            aria-label={t('market.assets.sortLabel')}
                        >
                            {currentSort.icon}
                            <span className="hidden sm:inline">{t(currentSort.labelKey)}</span>
                            <ChevronDown className="h-3.5 w-3.5 opacity-60" />
                        </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-44">
                        {SORT_OPTIONS.map((option) => (
                            <DropdownMenuItem key={option.value} onClick={() => setSort(option.value)} className="gap-2">
                                {option.icon}
                                {t(option.labelKey)}
                                {sort === option.value && <Check className="ml-auto h-3.5 w-3.5" />}
                            </DropdownMenuItem>
                        ))}
                    </DropdownMenuContent>
                </DropdownMenu>
            </div>
        </div>
    )
}

function EnginePill({ label, selected, onClick }: { label: string; selected: boolean; onClick: () => void }) {
    return (
        <button
            type="button"
            onClick={onClick}
            aria-pressed={selected}
            className={cn(
                'inline-flex h-7 items-center rounded-full border px-2.5 font-mono text-[11px] transition-colors',
                selected
                    ? 'border-gray-950 bg-gray-950 text-white dark:border-gray-100 dark:bg-gray-100 dark:text-gray-950'
                    : 'border-gray-200 text-gray-500 hover:border-gray-300 hover:text-gray-950 dark:border-gray-800 dark:text-gray-400 dark:hover:text-gray-100',
            )}
        >
            {label}
        </button>
    )
}
