package queue

import (
	"context"
	"log/slog"
	"sync"
	"time"

	"github.com/jackc/pgx/v5"
)

// Listener wraps PostgreSQL LISTEN/NOTIFY for event-driven wakeup.
// It runs a single background goroutine that listens for notifications and
// broadcasts them to all waiters via a shared channel.
type Listener struct {
	dsn     string
	channel string

	mu        sync.Mutex
	broadcast chan struct{} // closed-and-replaced on each notification to wake all waiters
	started   bool
	cancel    context.CancelFunc
}

// NewListener creates a Listener for the given PostgreSQL notification channel.
func NewListener(dsn string, channel string) *Listener {
	return &Listener{
		dsn:       dsn,
		channel:   channel,
		broadcast: make(chan struct{}),
	}
}

// Start begins the background listen loop. Safe to call multiple times.
func (l *Listener) Start(ctx context.Context) {
	l.mu.Lock()
	defer l.mu.Unlock()
	if l.started {
		return
	}
	l.started = true
	listenCtx, cancel := context.WithCancel(ctx)
	l.cancel = cancel
	go l.listenLoop(listenCtx)
}

// listenLoop connects to PostgreSQL and waits for notifications in a loop.
func (l *Listener) listenLoop(ctx context.Context) {
	for {
		if ctx.Err() != nil {
			return
		}
		l.listenOnce(ctx)
		// On connection error, wait before reconnect
		select {
		case <-ctx.Done():
			return
		case <-time.After(2 * time.Second):
		}
	}
}

// listenOnce establishes a connection, issues LISTEN, and processes notifications.
func (l *Listener) listenOnce(ctx context.Context) {
	connCtx, connCancel := context.WithTimeout(ctx, 5*time.Second)
	defer connCancel()

	conn, err := pgx.Connect(connCtx, l.dsn)
	if err != nil {
		slog.Warn("listener 连接失败", "channel", l.channel, "error", err)
		return
	}
	defer conn.Close(context.Background())

	if _, err := conn.Exec(ctx, "LISTEN "+pgx.Identifier{l.channel}.Sanitize()); err != nil {
		slog.Warn("LISTEN 命令失败", "channel", l.channel, "error", err)
		return
	}
	slog.Info("listener 已连接", "channel", l.channel)

	for {
		// Wait up to 60s per cycle (prevents indefinite connection hold on quiet channels)
		waitCtx, waitCancel := context.WithTimeout(ctx, 60*time.Second)
		_, err := conn.WaitForNotification(waitCtx)
		waitCancel()

		if ctx.Err() != nil {
			return
		}
		if err != nil {
			if waitCtx.Err() != nil {
				// Timeout — just re-loop to keep connection alive
				continue
			}
			slog.Warn("listener 通知等待失败", "channel", l.channel, "error", err)
			return // reconnect
		}

		// Broadcast to all waiters by closing and replacing the channel
		l.mu.Lock()
		close(l.broadcast)
		l.broadcast = make(chan struct{})
		l.mu.Unlock()
	}
}

// WaitChan returns a channel that will be closed when the next notification arrives.
// Multiple goroutines can call this concurrently — all will be woken.
func (l *Listener) WaitChan() <-chan struct{} {
	l.mu.Lock()
	defer l.mu.Unlock()
	return l.broadcast
}

// Close stops the background listen loop.
func (l *Listener) Close() {
	l.mu.Lock()
	defer l.mu.Unlock()
	if l.cancel != nil {
		l.cancel()
	}
	l.started = false
}

// --- Payload-aware listener for cache invalidation ---

// PayloadListener wraps PostgreSQL LISTEN/NOTIFY and calls a handler with
// each notification payload. Used by API Server for cache invalidation.
type PayloadListener struct {
	dsn     string
	channel string
}

// NewPayloadListener creates a listener that delivers notification payloads.
func NewPayloadListener(dsn string, channel string) *PayloadListener {
	return &PayloadListener{dsn: dsn, channel: channel}
}

// Listen starts a blocking loop that calls handler for each notification.
// It reconnects automatically on connection errors.
func (pl *PayloadListener) Listen(ctx context.Context, handler func(payload string)) {
	for {
		if ctx.Err() != nil {
			return
		}
		pl.listenOnce(ctx, handler)
		select {
		case <-ctx.Done():
			return
		case <-time.After(2 * time.Second):
		}
	}
}

func (pl *PayloadListener) listenOnce(ctx context.Context, handler func(payload string)) {
	connCtx, connCancel := context.WithTimeout(ctx, 5*time.Second)
	defer connCancel()

	conn, err := pgx.Connect(connCtx, pl.dsn)
	if err != nil {
		slog.Warn("payload listener 连接失败", "channel", pl.channel, "error", err)
		return
	}
	defer conn.Close(context.Background())

	if _, err := conn.Exec(ctx, "LISTEN "+pgx.Identifier{pl.channel}.Sanitize()); err != nil {
		slog.Warn("LISTEN 命令失败", "channel", pl.channel, "error", err)
		return
	}
	slog.Info("payload listener 已连接", "channel", pl.channel)

	for {
		waitCtx, waitCancel := context.WithTimeout(ctx, 60*time.Second)
		notification, err := conn.WaitForNotification(waitCtx)
		waitCancel()

		if ctx.Err() != nil {
			return
		}
		if err != nil {
			if waitCtx.Err() != nil {
				continue
			}
			slog.Warn("payload listener 通知等待失败", "channel", pl.channel, "error", err)
			return
		}

		if handler != nil && notification.Payload != "" {
			handler(notification.Payload)
		}
	}
}

