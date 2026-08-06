import { defineModule } from '@/platform/modules/define'

export const skillsModule = defineModule({
    id: 'skills',
    labelKey: 'layout.skills',
    contributions: {
        // 无 nav 贡献：/skills 已下线为 /tack/skills 的 redirect alias（技能正式家在
        // Tack 控制台），top-navbar 里对 /skills 的硬过滤补丁随之移除。
        routes: [{ path: '/skills' }],
        extensions: [
            {
                point: 'market.assetType',
                value: {
                    assetType: 'skill',
                    labelKey: 'market.assets.type.skill',
                    kindLabelKey: 'market.assets.kind.skill',
                    order: 40,
                    iconName: 'clipboard-list',
                    tone: 'fuchsia',
                    facets: ['category', 'tag'],
                    tagLabelKey: 'market.assets.facet.category',
                },
            },
            {
                point: 'task.kind',
                value: {
                    kind: 'skill-run',
                    labelKey: 'tasks.kind.skillRun',
                    descriptionKey: 'tasks.skillRunDesc',
                    order: 70,
                    iconName: 'clipboard-list',
                    badgeToneClassName: 'bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-500/15 dark:text-fuchsia-300',
                    dotClassName: 'bg-fuchsia-500',
                    cardIconClassName: 'border-fuchsia-100 bg-fuchsia-50 text-fuchsia-700',
                    showInTaskTypeCards: false,
                    visible: false,
                },
            },
        ],
    },
})
