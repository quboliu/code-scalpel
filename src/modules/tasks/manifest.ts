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
    },
})
