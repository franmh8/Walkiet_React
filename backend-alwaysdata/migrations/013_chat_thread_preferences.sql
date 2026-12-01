-- Ejecutar en la misma base de datos de chat-sync.php, después de sus tablas.
-- Preferencia privada por participante. No cambia miembros, mensajes ni radio PTT.
CREATE TABLE IF NOT EXISTS chat_thread_preferences (
 muted TINYINT UNSIGNED NOT NULL DEFAULT 0,
 hidden TINYINT UNSIGNED NOT NULL DEFAULT 0,
 hidden_message_id VARCHAR(64) NULL,
 PRIMARY KEY(thread_id,user_id),
 KEY thread_preferences_user(user_id),
 CONSTRAINT fk_thread_preferences_thread FOREIGN KEY(thread_id) REFERENCES chat_threads(id) ON DELETE CASCADE,
 CONSTRAINT fk_thread_preferences_user FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
AS SELECT t.id AS thread_id,u.id AS user_id FROM chat_threads t CROSS JOIN users u WHERE 1=0;
