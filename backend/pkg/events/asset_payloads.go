package events

import (
	"encoding/json"
	"fmt"
	"time"
)

// AssetPublishedPayload is the stable JSON payload for asset.published events.
// Keep json tags compatible with the existing platform_events jsonb shape.
type AssetPublishedPayload struct {
	AssetID            string `json:"asset_id"`
	OwnerID            string `json:"owner_id"`
	Visibility         any    `json:"visibility"`
	PublishedVersionID string `json:"published_version_id"`
	PublishedAt        string `json:"published_at"`
}

func NewAssetPublishedPayload(assetID, ownerID string, visibility any, publishedVersionID string, publishedAt time.Time) AssetPublishedPayload {
	return AssetPublishedPayload{
		AssetID:            assetID,
		OwnerID:            ownerID,
		Visibility:         visibility,
		PublishedVersionID: publishedVersionID,
		PublishedAt:        publishedAt.UTC().Format(time.RFC3339Nano),
	}
}

func (p AssetPublishedPayload) Map() (map[string]any, error) {
	raw, err := json.Marshal(p)
	if err != nil {
		return nil, fmt.Errorf("marshal asset.published payload: %w", err)
	}
	out := map[string]any{}
	if err := json.Unmarshal(raw, &out); err != nil {
		return nil, fmt.Errorf("unmarshal asset.published payload map: %w", err)
	}
	return out, nil
}

func ParseAssetPublishedPayload(payload map[string]any) (AssetPublishedPayload, error) {
	raw, err := json.Marshal(payload)
	if err != nil {
		return AssetPublishedPayload{}, fmt.Errorf("marshal asset.published payload map: %w", err)
	}
	var out AssetPublishedPayload
	if err := json.Unmarshal(raw, &out); err != nil {
		return AssetPublishedPayload{}, fmt.Errorf("parse asset.published payload: %w", err)
	}
	return out, nil
}
