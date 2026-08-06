import { defineModule } from '@/platform/modules/define'

export const tasksModule = defineModule({
    id: 'tasks',
    labelKey: 'layout.tasks',
    contributions: {
        nav: {
            href: '/tasks',
            labelKey: 'layout.tasks',
            order: 60,
            iconId: 'tasks',
            tone: 'purple',
        },
        routes: [{ path: '/tasks' }],
        extensions: [
            {
                point: 'task.kind',
                value: {
                    kind: 'routine',
                    labelKey: 'tasks.kind.routine',
                    descriptionKey: 'tasks.routineDesc',
                    order: 50,
                    iconName: 'repeat',
                    badgeToneClassName: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
                    dotClassName: 'bg-emerald-500',
                    cardIconClassName: 'border-emerald-100 bg-emerald-50 text-emerald-700',
                    showInTaskTypeCards: true,
                },
            },
        ],
    },
})
