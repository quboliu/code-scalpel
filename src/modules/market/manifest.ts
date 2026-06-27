import { defineModule } from '@/platform/modules/define'

export const marketModule = defineModule({
    id: 'market',
    labelKey: 'layout.market',
    contributions: {
        nav: {
            href: '/market',
            labelKey: 'layout.market',
            order: 70,
            iconId: 'market',
            tone: 'pink',
        },
        routes: [{ path: '/market' }],
    },
})
