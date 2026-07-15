import { codesetsModule } from './codesets/manifest'
import { diagramSetsModule } from './diagram-sets/manifest'
import { docCollectionsModule } from './doc-collections/manifest'
import { marketModule } from './market/manifest'
import { paradigmsModule } from './paradigms/manifest'
import { skillsModule } from './skills/manifest'
import { tackModule } from './tack/manifest'
import { tasksModule } from './tasks/manifest'
import { workbenchModule } from './workbench/manifest'
import type { ModuleManifest } from '@/platform/modules/types'

export const moduleManifests = [
    codesetsModule,
    docCollectionsModule,
    diagramSetsModule,
    skillsModule,
    tackModule,
    tasksModule,
    marketModule,
    workbenchModule,
    paradigmsModule,
] as const satisfies readonly ModuleManifest[]
