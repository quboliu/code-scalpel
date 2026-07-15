import { defineModule } from '@/platform/modules/define'

export const paradigmsModule = defineModule({
    id: 'paradigms',
    labelKey: 'paradigms.moduleLabel',
    contributions: {
        // 反摆设：范式不贡献顶层导航，只由灵魂条与 My Assets 货架导入。
        routes: [
            {
                path: '/paradigms',
                implementation: 'module',
                appRoutes: [
                    'src/app/(dashboard)/paradigms/page.tsx',
                    'src/app/(dashboard)/paradigms/[id]/page.tsx',
                ],
            },
        ],
    },
})
