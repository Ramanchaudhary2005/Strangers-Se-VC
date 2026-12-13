# Strangers Se VC
Private adult-only matchmaking prototype. Text, voice and video session matching uses a Cloudflare D1 backend; WebRTC sends media directly between consenting participants. The UI is not a simulation and has no fake user counts.
## Production gating
This is not a public safety-ready random video chat service. Before public launch, implement verified age assurance, abuse controls and persistent account/device enforcement, an active report-review and emergency escalation process, legal/privacy review, a TURN relay with appropriate privacy configuration, monitoring, and load tests. The beta's age checkbox is self-declaration only; direct calls can expose IP addresses. Reports are stored for review but no real-time AI moderation is claimed.

## Owner moderation
The access-restricted beta has an owner-only dashboard at `/moderation` with report categories, up to ten recent text messages when a report is submitted, persistent account blocks, ban/unban, and review history. It authorizes using the hosting platform's trusted signed-in identity and the server-only `MODERATOR_EMAIL` environment variable; do not trust caller-supplied identity headers when migrating off this host. It is not a live human moderation queue or automated nudity detector. Report evidence becomes eligible for cleanup after 30 days. Do not expose open public matching until adequate age assurance, active moderation and cross-device media tests are in place.

Run `node --test tests/moderation.test.cjs` for the SQL-backed moderation regression test (Node 22+).

## Manual adult approvals (no participant account login)
Visitors can request temporary access with a browser-local DOB confirmation. A private random reference and HttpOnly, Secure, SameSite cookie identify their pending request; the server stores only the credential hash. At `/moderation`, the owner signs in and approves only independently verified adults known to them. Guest grants expire after 24 hours, can be revoked, and never auto-approve. Public matching among unapproved visitors is blocked at the session API, not just hidden in the UI. Ban/block actions use the guest grant identity. Clearing cookies requires a new owner verification. Do not give approval to unknown visitors or solely based on their self-declared birthday.
