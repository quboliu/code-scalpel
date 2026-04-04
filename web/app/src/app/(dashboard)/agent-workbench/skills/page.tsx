'use client'

import { Zap } from 'lucide-react'
import { useI18n } from '@/lib/i18n'

export default function SkillsPage() {
    const { t } = useI18n()

    return (
        <div className="space-y-6">
            <p className="text-xs text-muted-foreground">
                技能是 Agent 的原子能力单元。每个技能拥有独立的角色定义、工具集和自主决策能力——给它一个目标，它自己决定怎么做。
            </p>

            <div className="flex flex-col items-center justify-center py-16 text-center">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-500 mb-4">
                    <Zap className="h-7 w-7" />
                </div>
                <h2 className="text-lg font-semibold text-foreground">尚无技能</h2>
                <p className="mt-2 max-w-md text-sm text-muted-foreground leading-relaxed">
                    技能与工作流不同——工作流是固定步骤的 Pipeline，技能是具备自主决策能力的 Agent。
                    给技能一个目标（如"审查这个项目的架构"），它会自行规划工具调用策略并生成分析报告。
                </p>
                <p className="mt-3 text-xs text-muted-foreground">
                    即将上线。
                </p>
            </div>
        </div>
    )
}
