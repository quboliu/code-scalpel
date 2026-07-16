'use client'

import Link from 'next/link'

import type { ParadigmAssetKind } from '@/lib/api'
import { useI18n } from '@/lib/i18n'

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
            className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-gray-200 bg-gray-50 p-0.5 dark:border-gray-800 dark:bg-gray-900"
        >
            <FlipLink
                href={instanceListHref(kind)}
                active={active === 'instances'}
                label={t(`paradigms.targetKind.${kind}`)}
            />
            <FlipLink
                href={paradigmSpaceHref(kind)}
                active={active === 'paradigms'}
                label={`✦ ${t('paradigms.moduleLabel')}`}
            />
        </nav>
    )
}

function FlipLink({ href, active, label }: { href: string; active: boolean; label: string }) {
    return (
        <Link
            href={href}
            aria-current={active ? 'page' : undefined}
            className={`inline-flex h-7 items-center rounded-full px-3 text-[12px] font-medium transition-colors ${
                active
                    ? 'bg-white text-[var(--cs-accent-text)] shadow-sm ring-1 ring-gray-200 dark:bg-gray-950 dark:ring-gray-700'
                    : 'text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100'
            }`}
        >
            {label}
        </Link>
    )
}
