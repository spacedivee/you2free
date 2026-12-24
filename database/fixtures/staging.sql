INSERT INTO metadata(key,value) VALUES ('environment','staging') ON CONFLICT(key) DO NOTHING;
