<?php
// Exclusivamente SSH/CLI. No existe un endpoint público para conceder permisos.
if (PHP_SAPI !== 'cli') { http_response_code(404); exit(); }
require_once dirname(__DIR__).'/conexion.php';
require_once dirname(__DIR__).'/channel-administration.php';
try {
    if (!channelAdministrationReady($pdo)) throw new RuntimeException('Primero ejecuta migrations/016_channel_administrators.sql.');
    $action = $argv[1] ?? '';
    if (in_array($action,['invite','cancel'],true) && count($argv)===3) {
        if(!channelInvitationsReady($pdo))throw new RuntimeException('Ejecuta de nuevo la migración 016 para habilitar invitaciones.');
        $email=strtolower(trim($argv[2]));
        if(strlen($email)>120 || !filter_var($email,FILTER_VALIDATE_EMAIL))throw new RuntimeException('Indica un correo válido.');
        $pdo->beginTransaction();
        if($action==='invite'){
            $stmt=$pdo->prepare('SELECT id FROM users WHERE LOWER(correo)=? LIMIT 1');$stmt->execute([$email]);
            if($stmt->fetchColumn())throw new RuntimeException('Esa cuenta ya existe. Usa grant para autorizarla.');
        }
        $pdo->prepare('UPDATE account_admin_invitations SET revoked_at=UTC_TIMESTAMP() WHERE email=? AND used_at IS NULL AND revoked_at IS NULL')->execute([$email]);
        if($action==='invite'){
            $code=bin2hex(random_bytes(32));$now=time();
            $pdo->prepare('INSERT INTO account_admin_invitations(token_hash,email,created_at,expires_at,used_by,used_at,revoked_at) VALUES(?,?,?,?,NULL,NULL,NULL)')->execute([hash('sha256',$code),$email,gmdate('Y-m-d H:i:s',$now),gmdate('Y-m-d H:i:s',$now+72*3600)]);
        }
        $pdo->commit();
        echo $action==='invite'?"Invitación para $email (un uso; caduca en 72 horas):\n$code\n":"Invitaciones pendientes canceladas para $email.\n";
        exit(0);
    }
    if ($action === 'list' && count($argv) === 2) {
        $rows=$pdo->query('SELECT u.id,u.name,u.correo,u.phone_number,u.callsign FROM account_administrators a JOIN users u ON u.id=a.user_id ORDER BY u.name,u.id')->fetchAll(PDO::FETCH_ASSOC);
        echo json_encode($rows,JSON_PRETTY_PRINT|JSON_UNESCAPED_UNICODE).PHP_EOL;
        exit(0);
    }
    if (!in_array($action,['grant','revoke'],true) || count($argv)!==3 || trim($argv[2])==='') {
        throw new RuntimeException('Uso: php scripts/channel-admin.php list | invite "correo" | cancel "correo" | grant "cuenta existente" | revoke "cuenta existente"');
    }
    $identifier=trim($argv[2]);
    $pdo->beginTransaction();
    $stmt=$pdo->prepare('SELECT id,name FROM users WHERE id=? OR LOWER(correo)=LOWER(?) OR phone_number=? OR LOWER(callsign)=LOWER(?) LIMIT 2 FOR UPDATE');
    $stmt->execute([$identifier,$identifier,$identifier,$identifier]);$matches=$stmt->fetchAll(PDO::FETCH_ASSOC);
    if(count($matches)!==1)throw new RuntimeException('La cuenta no existe o el dato coincide con varias cuentas. Usa el ID exacto del usuario.');
    $user=$matches[0];
    if($action==='grant')$pdo->prepare('INSERT IGNORE INTO account_administrators(user_id) VALUES(?)')->execute([$user['id']]);
    else $pdo->prepare('DELETE FROM account_administrators WHERE user_id=?')->execute([$user['id']]);
    $pdo->commit();
    echo ($action==='grant'?'Administrador habilitado: ':'Permiso de administrador retirado: ').$user['name'].' ('.$user['id'].')'.PHP_EOL;
}catch(Throwable $error){
    if($pdo->inTransaction())$pdo->rollBack();
    fwrite(STDERR,$error->getMessage().PHP_EOL);exit(1);
}
