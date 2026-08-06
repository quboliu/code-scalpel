package events

import (
	"encoding/json"
	"testing"
	"time"
)

func TestAssetPublishedPayloadJSONCompatibility(t *testing.T) {
	publishedAt := time.Date(2026, 6, 12, 8, 57, 0, 0, time.UTC)
	payload := NewAssetPublishedPayload("asset-1", "owner-1", "public", "version-1", publishedAt)
	m, err := payload.Map()
	if err != nil {
		t.Fatalf("Map: %v", err)
	}
	raw, err := json.Marshal(m)
	if err != nil {
		t.Fatalf("marshal map: %v", err)
	}
	want := `{"asset_id":"asset-1","owner_id":"owner-1","published_at":"2026-06-12T08:57:00Z","published_version_id":"version-1","visibility":"public"}`
	if string(raw) != want {
		t.Fatalf("json = %s, want %s", raw, want)
	}
	parsed, err := ParseAssetPublishedPayload(m)
	if err != nil {
		t.Fatalf("ParseAssetPublishedPayload: %v", err)
	}
	if parsed.AssetID != payload.AssetID || parsed.PublishedVersionID != payload.PublishedVersionID {
		t.Fatalf("parsed payload mismatch: %+v", parsed)
	}
}
