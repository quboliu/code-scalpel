'use client'

import Link from 'next/link'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { type Locale } from '@/lib/i18n'

export function EmptyMine({ locale, hasSpaceFiles }: { locale: Locale; hasSpaceFiles: boolean }) {
    const zh = locale === 'zh'
    return (
        <div className="rounded-xl border border-dashed border-gray-200 p-10 text-center dark:border-gray-700">
            <p className="text-sm text-gray-500">{zh ? '你还没有自己的图。' : 'You have no diagrams yet.'}</p>
            <p className="mx-auto mt-1 max-w-md text-xs text-gray-400">
                {hasSpaceFiles
                    ? zh
                        ? '本页只显示你的图；下方仍会列出来自 codeset 的图文件。'
                        : 'This page shows your own diagrams; diagram files from codesets are still listed below.'
                    : zh
                      ? '平台预置示例图库已移到 Market，可以去 Market 浏览并一键 Fork，或直接新建一张图。'
                      : 'Platform sample diagrams live in the Market. Browse and fork from there, or create a new diagram.'}
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <Link href="/market?type=diagram">
                    <Button size="sm" variant="outline" className="rounded-full px-3.5">
                        {zh ? '去 Market 浏览' : 'Browse Market'}
                    </Button>
                </Link>
                <Link href="/studio">
                    <Button size="sm" className="gap-1.5 rounded-full px-3.5">
                        <Plus className="h-3.5 w-3.5" />
                        {zh ? '新建图' : 'New diagram'}
                    </Button>
                </Link>
            </div>
        </div>
    )
}
