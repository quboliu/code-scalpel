package vocabulary

import (
	"reflect"
	"slices"
	"testing"
)

func TestIsCatalogEntityLabelAcceptsKnownLabels(t *testing.T) {
	for _, label := range []string{
		"Package",
		"File",
		"Class",
		"Struct",
		"Interface",
		"Function",
		"Method",
		"Variable",
		"Constant",
		"Enum",
		"TypeAlias",
		"Field",
		"Parameter",
	} {
		if !IsCatalogEntityLabel(label) {
			t.Fatalf("IsCatalogEntityLabel(%q) = false, want true", label)
		}
	}
}

func TestIsCatalogEntityLabelRejectsUnknownLabels(t *testing.T) {
	for _, label := range []string{"", "Entity", "Unknown", "function"} {
		if IsCatalogEntityLabel(label) {
			t.Fatalf("IsCatalogEntityLabel(%q) = true, want false", label)
		}
	}
}

func TestCatalogEntityLabelsReturnsSortedCopy(t *testing.T) {
	labels := CatalogEntityLabels()
	if !slices.IsSorted(labels) {
		t.Fatalf("CatalogEntityLabels() = %v, want sorted labels", labels)
	}

	want := []string{
		"Class",
		"Constant",
		"Enum",
		"Field",
		"File",
		"Function",
		"Interface",
		"Method",
		"Package",
		"Parameter",
		"Struct",
		"TypeAlias",
		"Variable",
	}
	if !reflect.DeepEqual(labels, want) {
		t.Fatalf("CatalogEntityLabels() = %v, want %v", labels, want)
	}

	labels[0] = "Changed"
	if got := CatalogEntityLabels()[0]; got == "Changed" {
		t.Fatalf("CatalogEntityLabels returned mutable backing store")
	}
}
