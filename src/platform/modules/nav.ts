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
        hoverText: 'hover:text-indigo-700',
        iconHover: 'group-hover:text-indigo-500',
        activeText: 'text-indigo-700',
        activeIcon: 'text-indigo-500',
    },
    yellow: {
        hoverText: 'hover:text-yellow-700',
        iconHover: 'group-hover:text-yellow-500',
        activeText: 'text-yellow-700',
        activeIcon: 'text-yellow-500',
    },
    blue: {
        hoverText: 'hover:text-blue-700',
        iconHover: 'group-hover:text-blue-500',
        activeText: 'text-blue-700',
        activeIcon: 'text-blue-500',
    },
    red: {
        hoverText: 'hover:text-red-700',
        iconHover: 'group-hover:text-red-500',
        activeText: 'text-red-700',
        activeIcon: 'text-red-500',
    },
    blueStrong: {
        hoverText: 'hover:text-blue-800',
        iconHover: 'group-hover:text-blue-600',
        activeText: 'text-blue-800',
        activeIcon: 'text-blue-600',
    },
    purple: {
        hoverText: 'hover:text-purple-700',
        iconHover: 'group-hover:text-purple-500',
        activeText: 'text-purple-700',
        activeIcon: 'text-purple-500',
    },
    pink: {
        hoverText: 'hover:text-pink-700',
        iconHover: 'group-hover:text-pink-500',
        activeText: 'text-pink-700',
        activeIcon: 'text-pink-500',
    },
    gray: {
        hoverText: 'hover:text-gray-900',
        iconHover: 'group-hover:text-gray-700',
        activeText: 'text-gray-900',
        activeIcon: 'text-gray-700',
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
