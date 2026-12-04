USE wifi_har;
INSERT INTO models (name, version, framework) VALUES ('Attention-GRU', 'MOCK-1.0', 'Not connected') ON DUPLICATE KEY UPDATE framework = VALUES(framework);
INSERT INTO sessions (name, started_at) VALUES ('Demo observation session', NOW());
