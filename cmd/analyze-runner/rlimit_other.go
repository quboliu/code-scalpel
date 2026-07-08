//go:build !linux

package main

type resourceLimits struct {
	cpuSeconds  int
	memoryBytes int64
	fileLimit   int
}

func applyResourceLimits(resourceLimits) error {
	return nil
}
