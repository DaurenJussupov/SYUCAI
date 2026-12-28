-- Additive migration: historical events are deliberately left without visitor IDs.
ALTER TABLE analytics_events ADD COLUMN visitor_id TEXT;
CREATE TABLE analytics_visitors (
 visitor_id TEXT PRIMARY KEY,
 first_seen TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 first_session TEXT NOT NULL,
 last_seen TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX analytics_visitors_first_seen ON analytics_visitors(first_seen);
CREATE INDEX analytics_visitors_last_seen ON analytics_visitors(last_seen);
CREATE INDEX analytics_visitor_page_time ON analytics_events(visitor_id,created_at) WHERE event='page_view' AND visitor_id IS NOT NULL;
