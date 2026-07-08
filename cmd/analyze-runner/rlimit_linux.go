//go:build linux

package main

import (
	"fmt"
	"syscall"
)

type resourceLimits struct {
	cpuSeconds  int
	memoryBytes int64
	fileLimit   int
}

func applyResourceLimits(limits resourceLimits) error {
	var errs []error
	if limits.cpuSeconds > 0 {
		limit := uint64(limits.cpuSeconds)
		if err := syscall.Setrlimit(syscall.RLIMIT_CPU, &syscall.Rlimit{Cur: limit, Max: limit}); err != nil {
			errs = append(errs, fmt.Errorf("RLIMIT_CPU: %w", err))
		}
	}
	if limits.memoryBytes > 0 {
		limit := uint64(limits.memoryBytes)
		if err := syscall.Setrlimit(syscall.RLIMIT_AS, &syscall.Rlimit{Cur: limit, Max: limit}); err != nil {
			errs = append(errs, fmt.Errorf("RLIMIT_AS: %w", err))
		}
		if err := syscall.Setrlimit(syscall.RLIMIT_DATA, &syscall.Rlimit{Cur: limit, Max: limit}); err != nil {
			errs = append(errs, fmt.Errorf("RLIMIT_DATA: %w", err))
		}
	}
	if limits.fileLimit > 0 {
		limit := uint64(limits.fileLimit)
		if err := syscall.Setrlimit(syscall.RLIMIT_NOFILE, &syscall.Rlimit{Cur: limit, Max: limit}); err != nil {
			errs = append(errs, fmt.Errorf("RLIMIT_NOFILE: %w", err))
		}
	}
	if len(errs) > 0 {
		return fmt.Errorf("%v", errs)
	}
	return nil
}
