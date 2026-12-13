CREATE TABLE guest_grants (
 id TEXT PRIMARY KEY, token_hash TEXT NOT NULL UNIQUE, actor TEXT NOT NULL UNIQUE,
 ref TEXT NOT NULL UNIQUE, status TEXT NOT NULL CHECK(status IN ('pending','approved','rejected','revoked')),
 created INTEGER NOT NULL, expires INTEGER NOT NULL, reviewed INTEGER
);
--> statement-breakpoint
CREATE INDEX guest_grants_status ON guest_grants(status,expires,created);
--> statement-breakpoint
CREATE TABLE guest_review_events (
 id TEXT PRIMARY KEY, grant_id TEXT NOT NULL, action TEXT NOT NULL, created INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX guest_review_events_created ON guest_review_events(created);
