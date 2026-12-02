-- Después de 002/006/013. La sesión revocada elimina también su registro web.
CREATE TABLE IF NOT EXISTS chat_web_push_subscriptions (
 endpoint_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT '' PRIMARY KEY,
 endpoint VARCHAR(2048) NOT NULL DEFAULT '',
 p256dh VARCHAR(87) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT '',
 auth VARCHAR(24) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT '',
 binding_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT '',
 server_url VARCHAR(512) NOT NULL DEFAULT '',
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 last_seen_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 KEY web_push_owner(user_id),
 KEY web_push_session(session_hash),
 CONSTRAINT fk_web_push_user FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
 CONSTRAINT fk_web_push_session FOREIGN KEY(session_hash) REFERENCES auth_sessions(token_hash) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
AS SELECT u.id AS user_id,s.token_hash AS session_hash FROM users u CROSS JOIN auth_sessions s WHERE 1=0;
