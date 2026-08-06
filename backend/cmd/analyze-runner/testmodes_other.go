//go:build !(unix || linux || darwin || freebsd || netbsd || openbsd)

package main

import (
	"fmt"
	"os"
	"time"

	"github.com/quboliu/code-scalpel/backend/pkg/sandbox"
)

func runMemhog() int {
	fmt.Fprintln(os.Stderr, "resource limit test mode is unavailable on this OS")
	return sandbox.RunnerExitResourceLimit
}

func runForkbomb(string) int {
	for {
		time.Sleep(time.Hour)
	}
}

func triggerCrash() {
	panic("hidden crash test mode")
}
