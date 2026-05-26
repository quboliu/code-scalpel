package metrics

import (
	"fmt"
	"sort"
	"strings"
	"testing"

	"github.com/prometheus/client_golang/prometheus"
	dto "github.com/prometheus/client_model/go"
)

type metricExpectation struct {
	name      string
	prefix    string
	labels    []string
	collector prometheus.Collector
	touch     func()
}

func assertMetric(t *testing.T, metric metricExpectation) {
	t.Helper()

	if !strings.HasPrefix(metric.name, "codescalpel_") {
		t.Fatalf("%s does not use codescalpel_ namespace", metric.name)
	}
	if metric.prefix != "" && !strings.HasPrefix(metric.name, metric.prefix) {
		t.Fatalf("%s does not use subsystem prefix %s", metric.name, metric.prefix)
	}

	assertDescriptorLabels(t, metric.collector, metric.name, metric.labels)
	metric.touch()
	assertGathered(t, metric.name, metric.labels)
}

func assertDescriptorLabels(t *testing.T, collector prometheus.Collector, wantName string, wantLabels []string) {
	t.Helper()

	ch := make(chan *prometheus.Desc, 1)
	collector.Describe(ch)
	close(ch)

	desc, ok := <-ch
	if !ok {
		t.Fatalf("%s: collector did not describe itself", wantName)
	}

	descText := desc.String()
	if !strings.Contains(descText, fmt.Sprintf(`fqName: "%s"`, wantName)) {
		t.Fatalf("descriptor name mismatch for %s: %s", wantName, descText)
	}

	gotLabels := parseVariableLabels(descText)
	if strings.Join(gotLabels, ",") != strings.Join(wantLabels, ",") {
		t.Fatalf("%s labels = %v, want %v", wantName, gotLabels, wantLabels)
	}
}

func assertGathered(t *testing.T, wantName string, wantLabels []string) {
	t.Helper()

	families, err := prometheus.DefaultGatherer.Gather()
	if err != nil {
		t.Fatalf("gather metrics: %v", err)
	}

	for _, family := range families {
		if family.GetName() != wantName {
			continue
		}
		if len(family.GetMetric()) == 0 {
			t.Fatalf("%s registered but has no samples after touch", wantName)
		}
		gotLabels := metricLabelNames(family.GetMetric()[0].GetLabel())
		if !sameLabelSet(gotLabels, wantLabels) {
			t.Fatalf("%s gathered labels = %v, want %v", wantName, gotLabels, wantLabels)
		}
		return
	}

	t.Fatalf("%s was not gathered from default registry", wantName)
}

func parseVariableLabels(descText string) []string {
	const marker = "variableLabels: {"
	start := strings.Index(descText, marker)
	if start < 0 {
		return nil
	}
	start += len(marker)
	end := strings.Index(descText[start:], "}")
	if end < 0 {
		return nil
	}
	raw := strings.TrimSpace(descText[start : start+end])
	if raw == "" {
		return nil
	}
	parts := strings.Split(raw, ",")
	for i := range parts {
		parts[i] = strings.TrimSpace(parts[i])
	}
	return parts
}

func metricLabelNames(labels []*dto.LabelPair) []string {
	names := make([]string, 0, len(labels))
	for _, label := range labels {
		if label.GetName() == "le" {
			continue
		}
		names = append(names, label.GetName())
	}
	return names
}

func sameLabelSet(got, want []string) bool {
	if len(got) != len(want) {
		return false
	}
	gotCopy := append([]string(nil), got...)
	wantCopy := append([]string(nil), want...)
	sort.Strings(gotCopy)
	sort.Strings(wantCopy)
	return strings.Join(gotCopy, ",") == strings.Join(wantCopy, ",")
}

func TestGenerationStorageAndMetaMetrics(t *testing.T) {
	tests := []metricExpectation{
		{
			name:      "codescalpel_generation_tokens_consumed_total",
			prefix:    "codescalpel_generation_",
			labels:    []string{"provider", "model", "token_type"},
			collector: GenerationTokensConsumedTotal,
			touch:     func() { GenerationTokensConsumedTotal.WithLabelValues("openai", "gpt-5", "input").Inc() },
		},
		{
			name:      "codescalpel_storage_db_open_connections",
			prefix:    "codescalpel_storage_",
			labels:    []string{"db"},
			collector: StorageDBOpenConnections,
			touch:     func() { StorageDBOpenConnections.WithLabelValues("postgres").Set(1) },
		},
		{
			name:      "codescalpel_metrics_catalog_version",
			prefix:    "codescalpel_metrics_",
			labels:    []string{"version"},
			collector: MetricsCatalogVersion,
			touch:     func() { MetricsCatalogVersion.WithLabelValues(metricsCatalogVersion).Set(1) },
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			assertMetric(t, tt)
		})
	}
}
