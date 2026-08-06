package vocabulary

import "sort"

var catalogEntityLabels = map[string]struct{}{
	"Package":   {},
	"File":      {},
	"Class":     {},
	"Struct":    {},
	"Interface": {},
	"Function":  {},
	"Method":    {},
	"Variable":  {},
	"Constant":  {},
	"Enum":      {},
	"TypeAlias": {},
	"Field":     {},
	"Parameter": {},
}

// IsCatalogEntityLabel reports whether label is accepted by catalog queries.
func IsCatalogEntityLabel(label string) bool {
	_, ok := catalogEntityLabels[label]
	return ok
}

// CatalogEntityLabels returns the catalog queryable entity labels in stable order.
func CatalogEntityLabels() []string {
	labels := make([]string, 0, len(catalogEntityLabels))
	for label := range catalogEntityLabels {
		labels = append(labels, label)
	}
	sort.Strings(labels)
	return labels
}
