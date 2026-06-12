-- task 202606120415-m4-p2-events-hooks：事件总线 + 脚本资产 + Hook。

CREATE TABLE IF NOT EXISTS platform_events (
    id         BIGSERIAL PRIMARY KEY,
    type       VARCHAR(96) NOT NULL,
    payload    JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_platform_events_type ON platform_events (type);
CREATE INDEX IF NOT EXISTS idx_platform_events_created_at ON platform_events (created_at);

CREATE TABLE IF NOT EXISTS event_subscriptions (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    subscriber_id   VARCHAR(128) NOT NULL UNIQUE,
    last_event_id   BIGINT NOT NULL DEFAULT 0,
    last_claimed_at TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_event_subscriptions_last_event_id ON event_subscriptions (last_event_id);

CREATE TABLE IF NOT EXISTS scripts (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name           VARCHAR(255) NOT NULL,
    description    TEXT,
    visibility     VARCHAR(16) NOT NULL DEFAULT 'private',
    forked_from_id UUID,
    recipe         JSONB NOT NULL DEFAULT '{}'::jsonb,
    enabled        BOOLEAN NOT NULL DEFAULT true,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_scripts_owner_id ON scripts (owner_id);
CREATE INDEX IF NOT EXISTS idx_scripts_visibility ON scripts (visibility);
CREATE INDEX IF NOT EXISTS idx_scripts_forked_from_id ON scripts (forked_from_id);
CREATE INDEX IF NOT EXISTS idx_scripts_enabled ON scripts (enabled);

CREATE TABLE IF NOT EXISTS hooks (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id          UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    event_type        VARCHAR(96) NOT NULL,
    filter            JSONB NOT NULL DEFAULT '{}'::jsonb,
    target            VARCHAR(16) NOT NULL,
    target_id         UUID NOT NULL,
    enabled           BOOLEAN NOT NULL DEFAULT true,
    last_triggered_at TIMESTAMPTZ,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_hooks_owner_id ON hooks (owner_id);
CREATE INDEX IF NOT EXISTS idx_hooks_event_enabled ON hooks (event_type, enabled);
CREATE INDEX IF NOT EXISTS idx_hooks_target_id ON hooks (target_id);

