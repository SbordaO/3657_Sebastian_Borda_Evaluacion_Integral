<?php

declare(strict_types=1);

use App\Core\Database;

// Ejecución exclusiva desde la terminal.
if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit('Acceso no permitido.');
}

require_once __DIR__ . '/../app/Core/bootstrap.php';

$email = strtolower(trim(
    (string)($_ENV['ADMIN_EMAIL'] ?? '')
));

$password = (string)($_ENV['ADMIN_PASSWORD'] ?? '');

$name = trim(
    (string)($_ENV['ADMIN_NAME'] ?? 'Administrador')
);

// Validar credenciales.
if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
    fwrite(STDERR, "Configurá un ADMIN_EMAIL válido.\n");
    exit(1);
}

if (strlen($password) < 10 || strlen($password) > 128) {
    fwrite(
        STDERR,
        "La contraseña debe tener entre 10 y 128 caracteres.\n"
    );

    exit(1);
}

if ($name === '') {
    $name = 'Administrador';
}

try {
    $pdo = Database::connection();

    // Comprobar que el correo no esté registrado.
    $check = $pdo->prepare(
        'SELECT id_usuario
         FROM usuarios
         WHERE email = ?
         LIMIT 1'
    );

    $check->execute([$email]);

    if ($check->fetch()) {
        fwrite(STDERR, "El correo ya está registrado.\n");
        exit(1);
    }

    // Generar hash seguro.
    $hash = password_hash(
        $password,
        PASSWORD_DEFAULT
    );

    // Crear administrador.
    $insert = $pdo->prepare(
        "INSERT INTO usuarios (
            nombre,
            email,
            password_hash,
            rol,
            activo,
            token_version
        ) VALUES (?, ?, ?, 'admin', 1, 0)"
    );

    $insert->execute([
        $name,
        $email,
        $hash
    ]);

    echo "Administrador creado correctamente.\n";
    echo "Eliminá ADMIN_PASSWORD del archivo .env.\n";
} catch (Throwable $e) {
    fwrite(
        STDERR,
        "No se pudo crear el administrador. Revisá la configuración y la base de datos.\n"
    );

    exit(1);
}
