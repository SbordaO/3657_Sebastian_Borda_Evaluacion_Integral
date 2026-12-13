USE yasnails;

CREATE TABLE IF NOT EXISTS usuarios (
    id_usuario INT NOT NULL AUTO_INCREMENT,
    nombre VARCHAR(210) NOT NULL,
    email VARCHAR(150) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,

    rol ENUM('admin', 'cliente', 'profesional') NOT NULL,

    id_cliente INT DEFAULT NULL,
    id_profesional INT DEFAULT NULL,

    activo TINYINT(1) NOT NULL DEFAULT 1,
    token_version INT UNSIGNED NOT NULL DEFAULT 0,
    creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (id_usuario),

    UNIQUE KEY uq_usuarios_email (email),
    UNIQUE KEY uq_usuarios_cliente (id_cliente),
    UNIQUE KEY uq_usuarios_profesional (id_profesional),

    CONSTRAINT fk_usuarios_cliente
        FOREIGN KEY (id_cliente)
        REFERENCES clientes(id_cliente)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

    CONSTRAINT fk_usuarios_profesional
        FOREIGN KEY (id_profesional)
        REFERENCES profesionales(id_profesional)
        ON UPDATE CASCADE
        ON DELETE RESTRICT

) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;


-- Migración de los administradores existentes.

INSERT INTO usuarios (
    nombre,
    email,
    password_hash,
    rol,
    activo
)
SELECT
    COALESCE(NULLIF(TRIM(a.nombre), ''), 'Administrador'),
    LOWER(TRIM(a.email)),
    a.password_hash,
    'admin',
    a.activo
FROM admin_users AS a
WHERE NOT EXISTS (
    SELECT 1
    FROM usuarios AS u
    WHERE u.email = LOWER(TRIM(a.email))
);