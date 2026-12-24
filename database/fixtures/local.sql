INSERT INTO metadata(key,value) VALUES ('environment','local') ON CONFLICT(key) DO NOTHING;
