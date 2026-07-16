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
                    // 镜像空间：与实例列表页互为翻转的按类型范式空间（静态段优先于 [id]）。
                    'src/app/(dashboard)/paradigms/codeset/page.tsx',
                    'src/app/(dashboard)/paradigms/document/page.tsx',
                    'src/app/(dashboard)/paradigms/diagram/page.tsx',
                ],
            },
        ],
    },
})
