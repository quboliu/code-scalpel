import {
    ArticleNavIcon,
    CodeNavIcon,
    DiagramNavIcon,
    MarketNavIcon,
    SkillsNavIcon,
    TackNavIcon,
    TasksNavIcon,
    WorkbenchNavIcon,
    type NavIconComponent,
} from '@/components/layout/hf-nav-icons'
import type { ModuleIconId, ModuleNavContribution, ModuleNavTone } from './types'
import { getEnabledModuleNav } from './registry'

export type ResolvedModuleNavItem = Omit<ModuleNavContribution, 'iconId'> & {
    icon: NavIconComponent
    hoverText: string
    iconHover: string
    activeText: string
    activeIcon: string
}

const toneClasses: Record<ModuleNavTone, Pick<ResolvedModuleNavItem, 'hoverText' | 'iconHover' | 'activeText' | 'activeIcon'>> = {
    indigo: {
        hoverText: 'hover:text-blue-700',
        iconHover: 'group-hover:text-blue-500',
        activeText: 'text-blue-700',
        activeIcon: 'text-blue-500',
    },
    yellow: {
        hoverText: 'hover:text-emerald-700',
        iconHover: 'group-hover:text-emerald-500',
        activeText: 'text-emerald-700',
        activeIcon: 'text-emerald-500',
    },
    blue: {
        hoverText: 'hover:text-violet-700',
        iconHover: 'group-hover:text-violet-500',
        activeText: 'text-violet-700',
        activeIcon: 'text-violet-500',
    },
    red: {
        hoverText: 'hover:text-rose-700',
        iconHover: 'group-hover:text-rose-500',
        activeText: 'text-rose-700',
        activeIcon: 'text-rose-500',
    },
    blueStrong: {
        hoverText: 'hover:text-rose-700',
        iconHover: 'group-hover:text-rose-500',
        activeText: 'text-rose-700',
        activeIcon: 'text-rose-500',
    },
    purple: {
        hoverText: 'hover:text-cyan-700',
        iconHover: 'group-hover:text-cyan-500',
        activeText: 'text-cyan-700',
        activeIcon: 'text-cyan-500',
    },
    pink: {
        hoverText: 'hover:text-fuchsia-700',
        iconHover: 'group-hover:text-fuchsia-500',
        activeText: 'text-fuchsia-700',
        activeIcon: 'text-fuchsia-500',
    },
    gray: {
        hoverText: 'hover:text-teal-700',
        iconHover: 'group-hover:text-teal-500',
        activeText: 'text-teal-700',
        activeIcon: 'text-teal-500',
    },
}

const iconComponents: Record<ModuleIconId, NavIconComponent> = {
    code: CodeNavIcon,
    article: ArticleNavIcon,
    diagram: DiagramNavIcon,
    skills: SkillsNavIcon,
    tack: TackNavIcon,
    tasks: TasksNavIcon,
    market: MarketNavIcon,
    workbench: WorkbenchNavIcon,
}

export function getResolvedModuleNav(): ResolvedModuleNavItem[] {
    return getEnabledModuleNav().map(({ iconId, ...item }) => ({
        ...item,
        icon: iconComponents[iconId],
        ...toneClasses[item.tone],
    }))
}
