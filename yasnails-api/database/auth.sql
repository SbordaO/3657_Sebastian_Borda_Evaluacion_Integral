-- Ejecutar después de database/yasnails.sql en la base de datos yasnails.
-- La contraseña se almacena como hash generado por password_hash(), nunca en texto plano.
USE `yasnails`;

CREATE TABLE IF NOT EXISTS `admin_users` (
  `id_admin` int NOT NULL AUTO_INCREMENT,
  `nombre` varchar(120) NOT NULL,
  `email` varchar(150) NOT NULL,
  `password_hash` varchar(255) NOT NULL,
  `activo` tinyint(1) NOT NULL DEFAULT 1,
  `creado_en` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id_admin`),
  UNIQUE KEY `uq_admin_users_email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
