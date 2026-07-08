//go:build unix || linux || darwin || freebsd || netbsd || openbsd

package main

import (
	"errors"
	"fmt"
	"os"
	"os/exec"
	"strconv"
	"strings"
	"syscall"
	"time"

	"github.com/quboliu/code-scalpel/backend/pkg/sandbox"
)

func runMemhog() int {
	const chunkSize = 8 << 20
	mmaps := make([][]byte, 0)
	for {
		data, err := syscall.Mmap(-1, 0, chunkSize, syscall.PROT_READ|syscall.PROT_WRITE, syscall.MAP_ANON|syscall.MAP_PRIVATE)
		if err != nil {
			if errors.Is(err, syscall.ENOMEM) {
				fmt.Fprintf(os.Stderr, "resource limit exceeded: %v\n", err)
				return sandbox.RunnerExitResourceLimit
			}
			fmt.Fprintf(os.Stderr, "memhog mmap: %v\n", err)
			return sandbox.RunnerExitAnalysisFailed
		}
		for i := 0; i < len(data); i += 4096 {
			data[i] = 1
		}
		mmaps = append(mmaps, data)
	}
}

func runForkbomb(pidFile string) int {
	pids := make([]string, 0, 8)
	for i := 0; i < 8; i++ {
		cmd := exec.Command("sleep", "60")
		cmd.Stdout = os.Stdout
		cmd.Stderr = os.Stderr
		if err := cmd.Start(); err != nil {
			fmt.Fprintf(os.Stderr, "start sleeper: %v\n", err)
			return sandbox.RunnerExitAnalysisFailed
		}
		pids = append(pids, strconv.Itoa(cmd.Process.Pid))
	}
	if strings.TrimSpace(pidFile) != "" {
		_ = os.WriteFile(pidFile, []byte(strings.Join(pids, "\n")+"\n"), 0o600)
	}
	for {
		time.Sleep(time.Hour)
	}
}

func triggerCrash() {
	_ = syscall.Kill(os.Getpid(), syscall.SIGSEGV)
	time.Sleep(time.Second)
	os.Exit(2)
}
