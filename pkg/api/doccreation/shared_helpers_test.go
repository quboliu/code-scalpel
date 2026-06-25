package doccreation

import (
	"encoding/json"
	"testing"

	"github.com/google/uuid"
)

func TestNormalizeTagsTrimsAndDedupes(t *testing.T) {
	got := normalizeTags([]string{" arch ", "", "doc", "arch", " doc "})

	var tags []string
	if err := json.Unmarshal([]byte(got), &tags); err != nil {
		t.Fatalf("normalizeTags returned invalid JSON: %v", err)
	}

	want := []string{"arch", "doc"}
	if len(tags) != len(want) {
		t.Fatalf("got %v want %v", tags, want)
	}
	for i := range want {
		if tags[i] != want[i] {
			t.Fatalf("got %v want %v", tags, want)
		}
	}
}

func TestSameUUIDPointer(t *testing.T) {
	left := uuid.New()
	right := left
	other := uuid.New()

	if !sameUUIDPointer(nil, nil) {
		t.Fatal("nil pointers should match")
	}
	if !sameUUIDPointer(&left, &right) {
		t.Fatal("same UUID values should match")
	}
	if sameUUIDPointer(&left, &other) {
		t.Fatal("different UUID values should not match")
	}
	if sameUUIDPointer(&left, nil) {
		t.Fatal("one nil pointer should not match")
	}
}
