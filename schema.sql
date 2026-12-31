-- D1: apply once before deploying the optional automatic checkout.
CREATE TABLE IF NOT EXISTS invoices (
 id INTEGER PRIMARY KEY AUTOINCREMENT CHECK(id BETWEEN 1 AND 99999),
 claim_hash TEXT NOT NULL UNIQUE,
 plan TEXT NOT NULL CHECK(plan IN ('personal','professional')),
 created_at INTEGER NOT NULL,
 expires_at INTEGER NOT NULL,
 ip_hash TEXT NOT NULL,
 txid TEXT UNIQUE,
 paid_at INTEGER,
 verify_window INTEGER,
 verify_count INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS invoice_rate ON invoices(ip_hash,created_at);
