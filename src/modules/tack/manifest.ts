import { defineModule } from '@/platform/modules/define'

export const tackModule = defineModule({
    id: 'tack',
    labelKey: 'layout.tack',
    dependencies: ['skills'],
    contributions: {
        nav: {
            href: '/tack',
            labelKey: 'layout.tack',
            order: 50,
            iconId: 'tack',
            tone: 'blueStrong',
        },
        routes: [{ path: '/tack' }],
    },
})
