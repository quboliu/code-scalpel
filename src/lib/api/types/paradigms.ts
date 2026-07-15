import type { components } from '@/lib/api-types.gen';

export type Paradigm = components['schemas']['Paradigm'];
export type ParadigmVisibility = components['schemas']['ParadigmVisibility'];
export type ParadigmTargetKind = components['schemas']['ParadigmTargetKind'];
export type ParadigmOrigin = components['schemas']['ParadigmOrigin'];
export type ParadigmAssetKind = components['schemas']['ParadigmAssetKind'];
export type ParadigmLinkOrigin = components['schemas']['ParadigmLinkOrigin'];
export type ParadigmReference = components['schemas']['ParadigmReference'];
export type ResolvedReferenceViaAsset = components['schemas']['ResolvedReferenceViaAsset'];
export type ResolvedParadigmReference = components['schemas']['ResolvedParadigmReference'];

export type ParadigmExtractionStatus = components['schemas']['ParadigmExtractionJobStatus'];
export type ParadigmExtraction = components['schemas']['ParadigmExtraction'];

// `ParadigmVersion` is already the public name of the legacy document-creation
// type. The S1/S2 API represents an immutable snapshot, so keep the barrel
// collision-free and make that distinction explicit at call sites.
export type ParadigmFrozenVersion = components['schemas']['ParadigmVersion'];
export type ParadigmAssetLink = components['schemas']['ParadigmAssetLink'];

export type ParadigmListResponse = components['schemas']['ParadigmList'];
export type ParadigmByAssetResponse = components['schemas']['ParadigmByAssetList'];
export type ParadigmVersionListResponse = components['schemas']['ParadigmVersionList'];
export type ParadigmAssetLinkListResponse = components['schemas']['ParadigmAssetLinkList'];

export type ParadigmUpdateRequest = components['schemas']['UpdateParadigmRequest'];
export type ParadigmFreezeVersionRequest = components['schemas']['FreezeParadigmVersionRequest'];

type GeneratedParadigmCreateAssetLinkRequest = components['schemas']['CreateParadigmAssetLinkRequest'];

// openapi-typescript treats a property carrying `default` as required, while
// the contract's required list and backend both allow link_origin to be omitted.
export type ParadigmCreateAssetLinkRequest =
    Omit<GeneratedParadigmCreateAssetLinkRequest, 'link_origin'> & {
        link_origin?: GeneratedParadigmCreateAssetLinkRequest['link_origin'];
    };

export interface ParadigmListFilters {
    target_kind?: ParadigmTargetKind;
    origin?: ParadigmOrigin;
}

export interface ParadigmByAssetParams {
    asset_kind: ParadigmAssetKind;
    asset_id: string;
}
