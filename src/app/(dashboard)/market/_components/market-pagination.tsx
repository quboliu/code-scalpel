import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'

export function Pagination({
    page,
    totalPages,
    onChange,
    t,
}: {
    page: number
    totalPages: number
    onChange: (page: number) => void
    t: (key: string, vars?: Record<string, string>) => string
}) {
    return (
        <nav className="flex items-center justify-center gap-2 pt-2" aria-label={t('market.assets.pagination')}>
            <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => onChange(page - 1)}
                aria-label={t('market.assets.prevPage')}
            >
                <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="px-2 text-sm text-neutral-500">
                {t('market.assets.pageOf', { page: String(page), total: String(totalPages) })}
            </span>
            <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => onChange(page + 1)}
                aria-label={t('market.assets.nextPage')}
            >
                <ChevronRight className="h-4 w-4" />
            </Button>
        </nav>
    )
}
