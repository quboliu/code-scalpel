import { defineModule } from '@/platform/modules/define'

export const workbenchModule = defineModule({
    id: 'workbench',
    labelKey: 'layout.workbench',
    contributions: {
        nav: {
            href: '/studio',
            labelKey: 'layout.workbench',
            order: 80,
            iconId: 'workbench',
            tone: 'gray',
        },
        routes: [{ path: '/studio' }],
    },
})
