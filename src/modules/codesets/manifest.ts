import { defineModule } from '@/platform/modules/define'

export const codesetsModule = defineModule({
    id: 'codesets',
    labelKey: 'layout.codesets',
    contributions: {
        nav: {
            href: '/codesets',
            labelKey: 'layout.codesets',
            order: 10,
            iconId: 'code',
            tone: 'indigo',
        },
        routes: [{ path: '/codesets' }],
        extensions: [
            {
                point: 'market.assetType',
                value: {
                    assetType: 'codeset',
                    labelKey: 'market.assets.type.codeset',
                    kindLabelKey: 'market.assets.kind.codeset',
                    order: 10,
                    iconName: 'folder-git-2',
                    tone: 'emerald',
                    facets: ['language', 'tag'],
                    tagLabelKey: 'market.assets.facet.language',
                },
            },
            {
                point: 'workbench.launcher',
                value: {
                    launcher: 'code',
                    href: '/workbench/code',
                    titleKey: 'workbench.home.newCode.title',
                    descriptionKey: 'workbench.home.newCode.desc',
                    iconName: 'code-2',
                    iconClassName: 'text-sky-700 bg-sky-50 border-sky-100',
                    order: 30,
                },
            },
            {
                point: 'task.kind',
                value: {
                    kind: 'analysis',
                    labelKey: 'tasks.kind.analysis',
                    descriptionKey: 'tasks.jobsDesc',
                    order: 10,
                    iconName: 'activity',
                    badgeToneClassName: 'bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300',
                    dotClassName: 'bg-sky-500',
                    cardIconClassName: 'border-sky-100 bg-sky-50 text-sky-700',
                    showInTaskTypeCards: true,
                },
            },
            {
                point: 'task.kind',
                value: {
                    kind: 'generation',
                    labelKey: 'tasks.kind.generation',
                    descriptionKey: 'tasks.generationDesc',
                    order: 20,
                    iconName: 'bot',
                    badgeToneClassName: 'bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300',
                    dotClassName: 'bg-violet-500',
                    cardIconClassName: 'border-violet-100 bg-violet-50 text-violet-700',
                    showInTaskTypeCards: true,
                },
            },
            {
                point: 'task.kind',
                value: {
                    kind: 'agent',
                    labelKey: 'tasks.kind.agent',
                    descriptionKey: 'tasks.agentDesc',
                    order: 30,
                    iconName: 'cpu',
                    badgeToneClassName: 'bg-cyan-100 text-cyan-700 dark:bg-cyan-500/15 dark:text-cyan-300',
                    dotClassName: 'bg-cyan-500',
                    cardIconClassName: 'border-cyan-100 bg-cyan-50 text-cyan-700',
                    showInTaskTypeCards: true,
                },
            },
            {
                point: 'task.kind',
                value: {
                    kind: 'profile-card',
                    labelKey: 'tasks.kind.profileCard',
                    descriptionKey: 'tasks.profileCardsDesc',
                    order: 40,
                    iconName: 'id-card',
                    badgeToneClassName: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
                    dotClassName: 'bg-rose-500',
                    cardIconClassName: 'border-rose-100 bg-rose-50 text-rose-700',
                    showInTaskTypeCards: true,
                },
            },
        ],
    },
})
