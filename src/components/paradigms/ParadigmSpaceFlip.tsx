'use client'

import Link from 'next/link'

import type { ParadigmAssetKind } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'

import { ParadigmGlyph } from './ParadigmGlyph'
import { instanceListHref, paradigmSpaceHref } from './paradigm-ui'

type Props = {
    kind: ParadigmAssetKind
    active: 'instances' | 'paradigms'
}

/**
 * 实例列表页 ⇄ 范式空间页的镜像翻转开关。
 * 同一个组件挂在两侧，保证来去对称：实例侧文案随资产类型，范式侧恒为「✦ 范式」。
 */
export function ParadigmSpaceFlip({ kind, active }: Props) {
    const { t } = useI18n()

    return (
        <nav
            aria-label={t('paradigms.space.flipAria')}
            className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-gray-100/90 p-0.5 shadow-inner ring-1 ring-gray-200/70 dark:bg-gray-900 dark:ring-gray-800"
        >
            <FlipLink href={instanceListHref(kind)} active={active === 'instances'}>
                {t(`paradigms.targetKind.${kind}`)}
            </FlipLink>
            <FlipLink href={paradigmSpaceHref(kind)} active={active === 'paradigms'}>
                <ParadigmGlyph className="mr-1" />
                <span className={active === 'paradigms' ? 'cs-paradigm-mark' : undefined}>
                    {t('paradigms.moduleLabel')}
                </span>
            </FlipLink>
        </nav>
    )
}

function FlipLink({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
    return (
        <Link
            href={href}
            aria-current={active ? 'page' : undefined}
            className={cn(
                'inline-flex h-7 items-center rounded-full px-3.5 text-[12px] font-semibold transition-all duration-200',
                active
                    ? 'bg-white text-gray-900 shadow-sm ring-1 ring-gray-200 dark:bg-gray-950 dark:text-gray-100 dark:ring-gray-700'
                    : 'text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100',
            )}
        >
            {children}
        </Link>
    )
}
