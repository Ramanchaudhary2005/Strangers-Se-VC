ALTER TABLE sessions ADD COLUMN actor TEXT;
--> statement-breakpoint
ALTER TABLE reports ADD COLUMN reporter_actor TEXT;
--> statement-breakpoint
ALTER TABLE reports ADD COLUMN reported_actor TEXT;
--> statement-breakpoint
ALTER TABLE reports ADD COLUMN reviewed INTEGER;
--> statement-breakpoint
CREATE INDEX sessions_actor ON sessions(actor,created);
--> statement-breakpoint
CREATE INDEX reports_review ON reports(status,created);
--> statement-breakpoint
CREATE TABLE account_blocks (a TEXT NOT NULL,b TEXT NOT NULL,created INTEGER NOT NULL,PRIMARY KEY(a,b));
--> statement-breakpoint
CREATE TABLE account_bans (actor TEXT PRIMARY KEY,created INTEGER NOT NULL,report_id TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE report_evidence (report_id TEXT NOT NULL,sender_role TEXT NOT NULL,payload TEXT NOT NULL,created INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX evidence_report ON report_evidence(report_id,created);
--> statement-breakpoint
CREATE TABLE moderation_events (id TEXT PRIMARY KEY,report_id TEXT NOT NULL,action TEXT NOT NULL,created INTEGER NOT NULL);
