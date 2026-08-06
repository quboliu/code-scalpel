'use client'

// TACK 布局：HF 式横向一级 tab（Skills 已并入 Workflows；LLM Config 更名「模型」）。
// 子页各自的筛选维度纵向放左栏（HF 图2 范式），此处只管一级导航。
import { Brain, Cpu, Home, Webhook, Wrench, Zap } from 'lucide-react'

import { SectionTabs } from '@/components/hf/SectionTabs'
import { useI18n } from '@/lib/i18n'

export default function TackLayout({ children }: { children: React.ReactNode }) {
    const { t, locale } = useI18n()
    const zh = locale === 'zh'

    return (
        <div>
            <SectionTabs
                moduleLabel="TACK"
                moduleHint="Agent console"
                tabs={[
                    { href: '/tack', label: t('tack.tabOverview'), exact: true, icon: Home },
                    { href: '/tack/skills', label: t('tack.tabSkills'), icon: Zap, aliases: ['/tack/workflows'] },
                    { href: '/tack/tools', label: t('tack.tabTools'), icon: Wrench },
                    { href: '/tack/memory', label: t('tack.tabMemory'), icon: Brain },
                    { href: '/tack/hooks', label: 'Hooks', icon: Webhook },
                    { href: '/tack/models', label: zh ? '模型' : 'Models', icon: Cpu, aliases: ['/tack/llm'] },
                ]}
            />
            <section className="min-w-0">{children}</section>
        </div>
    )
}
