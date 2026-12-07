<?php
// Permiso independiente del puesto (users.role), el perfil y los datos del cliente.
function channelAdministrationReady(PDO $db) {
    static $ready = [];
    $key = spl_object_hash($db);
    if (!array_key_exists($key, $ready)) {
        $ready[$key] = (bool)$db->query("SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='account_administrators'")->fetchColumn();
    }
    return $ready[$key];
}
function channelCanManage(PDO $db, $userId, $lock = false) {
    if (!channelAdministrationReady($db)) return false;
    $stmt = $db->prepare('SELECT user_id FROM account_administrators WHERE user_id=?' . ($lock ? ' FOR UPDATE' : ''));
    $stmt->execute([$userId]);
    return $stmt->fetchColumn() !== false;
}
function channelInvitationsReady(PDO $db) {
    return channelAdministrationReady($db) && (bool)$db->query("SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='account_admin_invitations'")->fetchColumn();
}
function channelAdminInvitation(PDO $db, $email, $code, $lock = false) {
    if (!is_string($code) || !preg_match('/^[a-f0-9]{64}$/D',strtolower(trim($code)))) return null;
    $hash=hash('sha256',strtolower(trim($code)));
    $stmt=$db->prepare('SELECT token_hash FROM account_admin_invitations WHERE token_hash=? AND email=? AND used_at IS NULL AND revoked_at IS NULL AND expires_at>UTC_TIMESTAMP()'.($lock?' FOR UPDATE':''));
    $stmt->execute([$hash,$email]);
    return $stmt->fetchColumn() ?: null;
}
