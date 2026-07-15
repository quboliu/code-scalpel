import type { components } from '@/lib/api-types.gen'
import type {
    AssetComposerReference,
    ComposerReference,
    ParadigmComposerReference,
} from './types'

export type BilinkComposerReference = AssetComposerReference | ParadigmComposerReference
export type ParadigmReferencePayload = components['schemas']['ParadigmReference']

/** S4b 参照与旧 Composer references 的唯一分流门。 */
export function isParadigmComposerReference(
    reference: ComposerReference,
): reference is BilinkComposerReference {
    return reference.kind === 'paradigm' || reference.kind === 'asset'
}

/**
 * 严格投影 UI chip 为 S4a wire contract。label / paradigmCount 等展示字段
 * 绝不进请求体；旧 Composer references 也不会混入 `paradigm_references`。
 */
export function serializeParadigmReferences(
    references: readonly ComposerReference[],
): ParadigmReferencePayload[] {
    const payloads: ParadigmReferencePayload[] = []
    for (const reference of references) {
        if (reference.kind === 'paradigm') {
            payloads.push({ kind: 'paradigm', id: reference.id })
            continue
        }
        if (reference.kind === 'asset') {
            payloads.push({
                kind: 'asset',
                asset_kind: reference.assetKind,
                id: reference.id,
            })
        }
    }
    return payloads
}
