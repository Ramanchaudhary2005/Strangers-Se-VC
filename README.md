# Strangers Se VC
An independent 18+ conversation project.
- `public-web/`: public Vercel-ready informational site and legal/safety pages. No public matchmaking API or matchmaking database, and no fake users.
- `private-beta/`: source of the separate access-restricted, server-backed React/Vinext beta with D1 signalling, text matching and WebRTC opt-in media. The private hosting identity and secrets are intentionally not in the repository.
- Before opening matching to the public: verify adulthood, build reliable moderation and abuse prevention, configure relayed WebRTC, test cross-device calls, put reporting review and account enforcement in place, and complete a legal/privacy review. Do not expose the beta's API while these are outstanding.
- Vercel Web Analytics is for aggregate public-page views only; no chat content or peer data is sent.

## Public live visitors
The public navbar shows anonymous foreground browser sessions seen within two minutes (not matching availability or unique individuals). The same tab keeps a random ID during navigation; it sends a heartbeat at most every 45 seconds while visible. The server uses one Redis sorted set with automatic expiry. Connect a dedicated free Upstash Redis database to this Vercel project and configure `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` (or the equivalent Vercel KV REST names), only as server-side environment variables. Without storage or on error the indicator shows "Count unavailable", never an invented count. No data is shared with the private beta.

The private beta now includes an owner-only report review dashboard, persistent account blocks, ban/unban and an audit log. The host's trusted signed-in identity is required. Configure `MODERATOR_EMAIL` as server-only. The public site is still informational; this is not automated or live moderation. See `private-beta/README.md` for tests.

Visitors can now request guest access without creating an account. The native chat backend requires a valid owner-approved guest credential and uses a separate sign-in for owner moderation. No open unapproved public matchmaking is enabled.
