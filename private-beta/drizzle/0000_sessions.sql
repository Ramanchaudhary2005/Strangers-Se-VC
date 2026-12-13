CREATE TABLE sessions (
 id TEXT PRIMARY KEY, token TEXT NOT NULL, mode TEXT NOT NULL, lang TEXT NOT NULL,
 state TEXT NOT NULL DEFAULT 'waiting', room TEXT, seen INTEGER NOT NULL,
 created INTEGER NOT NULL, messages INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE INDEX sessions_waiting ON sessions(state,mode,seen);
--> statement-breakpoint
CREATE TABLE rooms (
 id TEXT PRIMARY KEY, a TEXT NOT NULL, b TEXT NOT NULL, created INTEGER NOT NULL, ended INTEGER
);
--> statement-breakpoint
CREATE INDEX rooms_a ON rooms(a,ended);
--> statement-breakpoint
CREATE INDEX rooms_b ON rooms(b,ended);
--> statement-breakpoint
CREATE TABLE signals (
 id INTEGER PRIMARY KEY AUTOINCREMENT, room TEXT NOT NULL, sender TEXT NOT NULL,
 kind TEXT NOT NULL, payload TEXT NOT NULL, created INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX signals_room ON signals(room,id);
--> statement-breakpoint
CREATE TABLE blocks (a TEXT NOT NULL,b TEXT NOT NULL,created INTEGER NOT NULL,PRIMARY KEY(a,b));
--> statement-breakpoint
CREATE TABLE reports (
 id TEXT PRIMARY KEY, room TEXT NOT NULL, reporter TEXT NOT NULL, reported TEXT NOT NULL,
 category TEXT NOT NULL, created INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pending'
);
