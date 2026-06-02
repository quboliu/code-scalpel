'use client'

import Link from 'next/link'
import { Archive, Code2, FileText, Sparkles } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useI18n } from '@/lib/i18n'

type WorkbenchCard = {
    href: string
    title: string
    desc: string
    cta: string
    icon: typeof Sparkles
    tone: string
}

export default function WorkbenchOverview() {
    const { t } = useI18n()

    const cards: WorkbenchCard[] = [
        {
            href: '/workbench/draw',
            title: t('workbench.cards.draw.title'),
            desc: t('workbench.cards.draw.desc'),
            cta: t('workbench.cards.draw.cta'),
            icon: Sparkles,
            tone: 'text-violet-700 bg-violet-50 border-violet-100',
        },
        {
            href: '/workbench/doc',
            title: t('workbench.cards.doc.title'),
            desc: t('workbench.cards.doc.desc'),
            cta: t('workbench.comingSoon'),
            icon: FileText,
            tone: 'text-emerald-700 bg-emerald-50 border-emerald-100',
        },
        {
            href: '/workbench/code',
            title: t('workbench.cards.code.title'),
            desc: t('workbench.cards.code.desc'),
            cta: t('workbench.comingSoon'),
            icon: Code2,
            tone: 'text-sky-700 bg-sky-50 border-sky-100',
        },
        {
            // Bucket（草稿盘）：仿网盘，藏在 Workbench 背后，不占顶导航。
            href: '/studio',
            title: t('workbench.cards.bucket.title'),
            desc: t('workbench.cards.bucket.desc'),
            cta: t('workbench.cards.bucket.cta'),
            icon: Archive,
            tone: 'text-amber-700 bg-amber-50 border-amber-100',
        },
    ]

    return (
        <div className="mx-auto h-full w-full max-w-6xl">
            <div className="mb-3">
                <h1 className="text-foreground text-xl font-semibold">{t('layout.workbench')}</h1>
                <p className="mt-1 text-sm text-muted-foreground">{t('workbench.subtitle')}</p>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
                {cards.map((card) => (
                    <Link key={card.href} href={card.href}>
                        <Card className="h-full transition-shadow hover:shadow-md">
                            <CardHeader>
                                <div className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border ${card.tone}`}>
                                    <card.icon className="h-4 w-4" />
                                </div>
                                <CardTitle className="mt-3">{card.title}</CardTitle>
                                <CardDescription>{card.desc}</CardDescription>
                            </CardHeader>
                            <CardContent>
                                <div className="text-sm font-medium text-primary">{card.cta}</div>
                            </CardContent>
                        </Card>
                    </Link>
                ))}
            </div>
        </div>
    )
}
