package worker

import (
	"context"
	"errors"
	"log/slog"
	"testing"
)

type recordingProgressUpdater struct {
	values       []int
	failuresLeft int
}

func (r *recordingProgressUpdater) UpdateProgress(ctx context.Context, jobID string, progress int) error {
	if r.failuresLeft > 0 {
		r.failuresLeft--
		return errors.New("temporary update failure")
	}
	r.values = append(r.values, progress)
	return nil
}

func TestJobProgressReporterSkipsRepeatedAndRegressingProgress(t *testing.T) {
	updater := &recordingProgressUpdater{}
	reporter := newJobProgressReporter(updater, "job-1", slog.Default(), 70)

	for _, progress := range []int{70, 71, 71, 72, 72, 71, 99, 99} {
		reporter.report(context.Background(), progress)
	}

	want := []int{71, 72, 99}
	if len(updater.values) != len(want) {
		t.Fatalf("progress writes = %v, want %v", updater.values, want)
	}
	for i := range want {
		if updater.values[i] != want[i] {
			t.Fatalf("progress writes = %v, want %v", updater.values, want)
		}
	}
}

func TestJobProgressReporterRetriesAfterUpdateFailure(t *testing.T) {
	updater := &recordingProgressUpdater{failuresLeft: 1}
	reporter := newJobProgressReporter(updater, "job-1", slog.Default(), 70)

	reporter.report(context.Background(), 71)
	reporter.report(context.Background(), 71)

	want := []int{71}
	if len(updater.values) != len(want) || updater.values[0] != want[0] {
		t.Fatalf("progress writes = %v, want %v", updater.values, want)
	}
}
