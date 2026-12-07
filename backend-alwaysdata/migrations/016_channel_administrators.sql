-- Ejecutar en la misma BD de users y auth_sessions. Repetible y sin usuarios de ejemplo.
-- No concede permisos automáticamente a creadores antiguos ni por users.role.
-- El ID hereda tipo y collation de users para instalaciones existentes.
CREATE TABLE IF NOT EXISTS account_administrators (
 granted_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(user_id),
 CONSTRAINT fk_account_administrator_user FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
AS SELECT id AS user_id FROM users WHERE 1=0;

-- La invitación solo guarda la huella del código, con correo, vencimiento y uso único.
CREATE TABLE IF NOT EXISTS account_admin_invitations (
 token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT '' PRIMARY KEY,
 email VARCHAR(120) NOT NULL DEFAULT '',
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 expires_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 used_at DATETIME NULL,
 revoked_at DATETIME NULL,
 KEY admin_invitation_email(email),
 CONSTRAINT fk_admin_invitation_user FOREIGN KEY(used_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
AS SELECT u.id AS used_by FROM users source LEFT JOIN users u ON 1=0 WHERE 1=0;
