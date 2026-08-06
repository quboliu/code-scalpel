import { flagKeyForModule } from './flags'
import type { ModuleManifest } from './types'

export function defineModule(
    input: Omit<ModuleManifest, 'apiVersion' | 'flag' | 'version'> & {
        version?: string
    },
): ModuleManifest {
    return {
        ...input,
        apiVersion: 'module-v1',
        version: input.version ?? '1.0.0',
        flag: flagKeyForModule(input.id),
    }
}
