<?php
declare(strict_types=1);

namespace App\Middleware;

use App\Core\Database;
use App\Core\Jwt;
use App\Core\Response;
use PDO;

final class AuthMiddleware
{
    /**
     * Comprueba el JWT y consulta nuevamente
     * al usuario en la base de datos.
     */
    public static function requireAuthenticated(): array
    {
        $token = (string)($_COOKIE['yasnails_auth'] ?? '');

        // Compatibilidad con clientes API como Postman.
        if ($token === '') {
            $headers = function_exists('getallheaders')
                ? getallheaders()
                : [];

            $authorization =
                $headers['Authorization']
                ?? $headers['authorization']
                ?? $_SERVER['HTTP_AUTHORIZATION']
                ?? '';

            if (
                preg_match(
                    '/^Bearer\s+(.+)$/i',
                    trim((string)$authorization),
                    $matches
                )
            ) {
                $token = trim($matches[1]);
            }
        }

        if ($token === '') {
            Response::json([
                'success' => false,
                'message' => 'Autenticación requerida.'
            ], 401);
        }

        try {
            $claims = Jwt::verify($token);

        } catch (\Throwable $e) {

            error_log(
                'JWT verification error: ' . $e->getMessage()
            );

            $claims = null;
        }

        if (!$claims) {
            Response::json([
                'success' => false,
                'message' => 'La sesión no es válida o venció.'
            ], 401);
        }

        // Consultamos el usuario actual.
        $query = Database::connection()->prepare(
            'SELECT
                id_usuario,
                nombre,
                email,
                rol,
                id_cliente,
                id_profesional,
                activo,
                token_version
             FROM usuarios
             WHERE id_usuario = ?
             LIMIT 1'
        );

        $query->execute([
            (int)$claims['sub']
        ]);

        $user = $query->fetch(PDO::FETCH_ASSOC);

        if (!$user || (int)$user['activo'] !== 1) {
            Response::json([
                'success' => false,
                'message' => 'La cuenta no existe o está desactivada.'
            ], 401);
        }

        // Evita que un token antiguo conserve un rol anterior.
        if (
            ($claims['role'] ?? null) !== $user['rol']
            || (int)($claims['ver'] ?? -1)
                !== (int)$user['token_version']
        ) {
            Response::json([
                'success' => false,
                'message' => 'La sesión dejó de ser válida. Iniciá sesión nuevamente.'
            ], 401);
        }

        return $user;
    }


    /**
     * Comprueba si el rol tiene acceso.
     * Acepta uno o varios roles.
     */
    public static function requireRole(
        string|array $allowedRoles
    ): array {

        $user = self::requireAuthenticated();

        $roles = is_array($allowedRoles)
            ? $allowedRoles
            : [$allowedRoles];

        if (!in_array($user['rol'], $roles, true)) {
            Response::json([
                'success' => false,
                'message' => 'No tenés permisos para realizar esta operación.'
            ], 403);
        }

        return $user;
    }


    /**
     * Mantiene compatibilidad con las rutas actuales.
     */
    public static function requireAdmin(): array
    {
        return self::requireRole('admin');
    }
}