-- Después de 006. Repetible: conserva códigos existentes y datos de usuarios.
ALTER TABLE security_challenges
  MODIFY purpose ENUM('email_change','password_reset','phone_change') NOT NULL DEFAULT 'password_reset';

SET @walkiet_phone_column = (
  SELECT IF(COUNT(*)=0,
    'ALTER TABLE security_challenges ADD COLUMN target_phone VARCHAR(10) NULL',
    'SELECT 1')
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='security_challenges' AND COLUMN_NAME='target_phone'
);
PREPARE walkiet_phone_stmt FROM @walkiet_phone_column;
EXECUTE walkiet_phone_stmt;
DEALLOCATE PREPARE walkiet_phone_stmt;
