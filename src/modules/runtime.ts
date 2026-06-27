import { codesetsRuntime } from './codesets/runtime'
import { diagramSetsRuntime } from './diagram-sets/runtime'
import { docCollectionsRuntime } from './doc-collections/runtime'
import { skillsRuntime } from './skills/runtime'
import type { ModuleRuntime } from '@/platform/modules/runtime-types'

export const moduleRuntimes = [
    codesetsRuntime,
    docCollectionsRuntime,
    diagramSetsRuntime,
    skillsRuntime,
] as const satisfies readonly ModuleRuntime[]
