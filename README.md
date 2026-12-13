# Strangers Se VC
An independent 18+ conversation project.
- `public-web/`: public Vercel-ready informational site and legal/safety pages. No public matchmaking API or database, and no fake users.
- `private-beta/`: source of the separate access-restricted, server-backed React/Vinext beta with D1 signalling, text matching and WebRTC opt-in media. The private hosting identity and secrets are intentionally not in the repository.
- Before opening matching to the public: verify adulthood, build reliable moderation and abuse prevention, configure relayed WebRTC, test cross-device calls, put reporting review and account enforcement in place, and complete a legal/privacy review. Do not expose the beta's API while these are outstanding.
- Vercel Web Analytics is for aggregate public-page views only; no chat content or peer data is sent.
