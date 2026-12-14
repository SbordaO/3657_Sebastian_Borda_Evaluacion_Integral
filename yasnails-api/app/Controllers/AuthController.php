<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Core\Database;
use App\Core\Jwt;
use App\Core\Request;
use App\Core\Response;
use App\Middleware\AuthMiddleware;
use PDO;

final class AuthController
{
    /**
     * REGISTRO PÚBLICO
     *
     * Crea exclusivamente cuentas de clientes.
     * Nunca acepta que el usuario elija su propio rol.
     */
    public function register(): never
    {
        $input = Request::body();

        $nombres = trim((string)($input['nombres'] ?? ''));
        $apellidos = trim((string)($input['apellidos'] ?? ''));
        $telefono = trim((string)($input['telefono'] ?? ''));
        $email = strtolower(trim((string)($input['email'] ?? '')));
        $password = $input['password'] ?? null;

        $errors = [];

        if ($nombres === '' || strlen($nombres) > 100) {
            $errors['nombres'] = 'Ingresá un nombre válido.';
        }

        if ($apellidos === '' || strlen($apellidos) > 100) {
            $errors['apellidos'] = 'Ingresá un apellido válido.';
        }

        if (
            !filter_var($email, FILTER_VALIDATE_EMAIL)
            || strlen($email) > 150
        ) {
            $errors['email'] = 'Ingresá un correo válido.';
        }

        if ($telefono !== '' && strlen($telefono) > 20) {
            $errors['telefono'] = 'El teléfono es demasiado largo.';
        }

        if (
            !is_string($password)
            || strlen($password) < 10
            || strlen($password) > 128
        ) {
            $errors['password'] =
                'La contraseña debe tener entre 10 y 128 caracteres.';
        }

        if ($errors) {
            Response::json([
                'success' => false,
                'message' => 'Revisá los datos ingresados.',
                'errors' => $errors
            ], 400);
        }

        $pdo = Database::connection();

        $check = $pdo->prepare(
            'SELECT id_usuario
             FROM usuarios
             WHERE email = ?
             LIMIT 1'
        );

        $check->execute([$email]);

        if ($check->fetch()) {
            Response::json([
                'success' => false,
                'message' => 'No se pudo crear la cuenta con esos datos.'
            ], 409);
        }

        try {
            $pdo->beginTransaction();

            // Primero creamos el perfil de cliente.

            $clientInsert = $pdo->prepare(
                'INSERT INTO clientes
                (nombres, apellidos, telefono, email, activo)
                VALUES (?, ?, ?, ?, 1)'
            );

            $clientInsert->execute([
                $nombres,
                $apellidos,
                $telefono !== '' ? $telefono : null,
                $email
            ]);

            $clientId = (int)$pdo->lastInsertId();

            // Después creamos la cuenta de acceso.

            $fullName = trim($nombres . ' ' . $apellidos);

            $userInsert = $pdo->prepare(
                "INSERT INTO usuarios
                (nombre, email, password_hash, rol, id_cliente, activo)
                VALUES (?, ?, ?, 'cliente', ?, 1)"
            );

            $userInsert->execute([
                $fullName,
                $email,
                password_hash($password, PASSWORD_DEFAULT),
                $clientId
            ]);

            $userId = (int)$pdo->lastInsertId();

            $pdo->commit();
        } catch (\Throwable $e) {

            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }

            throw $e;
        }

        $user = [
            'id_usuario' => $userId,
            'nombre' => $fullName,
            'email' => $email,
            'rol' => 'cliente',
            'id_cliente' => $clientId,
            'id_profesional' => null,
            'token_version' => 0
        ];

        $this->startSession($user);

        Response::json([
            'success' => true,
            'message' => 'Cuenta creada correctamente.',
            'user' => $this->publicUser($user)
        ], 201);
    }


    /**
     * LOGIN GENERAL
     *
     * Puede autenticar administradores,
     * clientes y profesionales.
     */
    public function login(): never
    {
        $input = Request::body();

        $email = strtolower(
            trim((string)($input['email'] ?? ''))
        );

        $password = $input['password'] ?? null;

        if (
            !filter_var($email, FILTER_VALIDATE_EMAIL)
            || !is_string($password)
            || $password === ''
        ) {
            Response::json([
                'success' => false,
                'message' => 'Ingresá un correo válido y una contraseña.'
            ], 400);
        }

        $query = Database::connection()->prepare(
            'SELECT
                id_usuario,
                nombre,
                email,
                password_hash,
                rol,
                id_cliente,
                id_profesional,
                activo,
                token_version
             FROM usuarios
             WHERE email = ?
             LIMIT 1'
        );

        $query->execute([$email]);

        $user = $query->fetch(PDO::FETCH_ASSOC);

        if (
            !$user
            || (int)$user['activo'] !== 1
            || !password_verify($password, $user['password_hash'])
        ) {
            Response::json([
                'success' => false,
                'message' => 'Correo o contraseña incorrectos.'
            ], 401);
        }

        $this->startSession($user);

        Response::json([
            'success' => true,
            'message' => 'Inicio de sesión correcto.',
            'user' => $this->publicUser($user)
        ]);
    }


    /**
     * USUARIO ACTUAL
     */
    public function me(): never
    {
        $user = AuthMiddleware::requireAuthenticated();

        Response::json([
            'success' => true,
            'user' => $this->publicUser($user)
        ]);
    }


    /**
     * CIERRE DE SESIÓN
     */
    public function logout(): never
    {
        $user = AuthMiddleware::requireAuthenticated();

        $statement = Database::connection()->prepare(
            'UPDATE usuarios
             SET token_version = token_version + 1
             WHERE id_usuario = ?'
        );

        $statement->execute([
            (int)$user['id_usuario']
        ]);

        $this->clearSessionCookie();

        Response::json([
            'success' => true,
            'message' => 'Sesión cerrada correctamente.'
        ]);
    }


    /**
     * GENERACIÓN DE SESIÓN
     */
    private function startSession(array $user): void
    {
        $ttl = max(
            300,
            (int)($_ENV['JWT_TTL'] ?? 7200)
        );

        $token = Jwt::issue([
            'sub' => (string)$user['id_usuario'],
            'email' => (string)$user['email'],
            'name' => (string)$user['nombre'],
            'role' => (string)$user['rol'],
            'ver' => (int)$user['token_version']
        ]);

        $secure = isset($_SERVER['HTTPS'])
            && $_SERVER['HTTPS'] !== ''
            && $_SERVER['HTTPS'] !== 'off';

        setcookie('yasnails_auth', $token, [
            'expires' => time() + $ttl,
            'path' => $this->cookiePath(),
            'secure' => $secure,
            'httponly' => true,
            'samesite' => 'Lax'
        ]);
    }


    private function clearSessionCookie(): void
    {
        $secure = isset($_SERVER['HTTPS'])
            && $_SERVER['HTTPS'] !== ''
            && $_SERVER['HTTPS'] !== 'off';

        setcookie('yasnails_auth', '', [
            'expires' => time() - 3600,
            'path' => $this->cookiePath(),
            'secure' => $secure,
            'httponly' => true,
            'samesite' => 'Lax'
        ]);
    }


    private function cookiePath(): string
    {
        $scriptPath = str_replace(
            '\\',
            '/',
            (string)($_SERVER['SCRIPT_NAME'] ?? '/')
        );

        $basePath = rtrim(dirname($scriptPath), '/.');

        return $basePath === '' ? '/' : $basePath;
    }


    /**
     * Nunca devolvemos el hash de contraseña.
     */
    private function publicUser(array $user): array
    {
        return [
            'id' => (int)$user['id_usuario'],
            'name' => (string)$user['nombre'],
            'email' => (string)$user['email'],
            'role' => (string)$user['rol'],

            'id_cliente' => isset($user['id_cliente'])
                ? (int)$user['id_cliente']
                : null,

            'id_profesional' => isset($user['id_profesional'])
                ? (int)$user['id_profesional']
                : null
        ];
    }
}
