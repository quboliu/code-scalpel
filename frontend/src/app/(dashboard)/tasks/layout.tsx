'use client'

// Monitor 布局：HF 式横向一级 tab；子页筛选纵向左栏（各页自管）。
import { Activity, Bot, ListChecks, Repeat, ServerCog } from 'lucide-react'

import { SectionTabs } from '@/components/hf/SectionTabs'
import { useI18n } from '@/lib/i18n'

export default function TasksLayout({ children }: { children: React.ReactNode }) {
    const { locale } = useI18n()
    const zh = locale === 'zh'

    return (
        <div>
            <SectionTabs
                moduleLabel="MONITOR"
                moduleHint="Execution layer"
                tabs={[
                    { href: '/tasks', label: zh ? '总览' : 'Overview', exact: true, icon: Activity },
                    { href: '/tasks/all', label: zh ? '全部任务' : 'All Tasks', icon: ListChecks },
                    { href: '/tasks/routines', label: zh ? '例程' : 'Routines', icon: Repeat },
                    { href: '/tasks/agent', label: zh ? 'Agent 会话' : 'Agent Sessions', icon: Bot },
                    { href: '/tasks/services', label: zh ? '服务' : 'Services', icon: ServerCog },
                ]}
            />
            <section className="min-w-0">{children}</section>
        </div>
    )
}
