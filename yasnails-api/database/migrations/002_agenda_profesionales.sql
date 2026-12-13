
USE yasnails;

-- Horarios habituales de cada profesional.
-- dia_semana: 1 lunes, 2 martes ... 7 domingo.

CREATE TABLE IF NOT EXISTS horarios_profesionales (
    id_horario INT NOT NULL AUTO_INCREMENT,
    id_profesional INT NOT NULL,
    dia_semana TINYINT UNSIGNED NOT NULL,
    hora_inicio TIME NOT NULL,
    hora_fin TIME NOT NULL,
    activo TINYINT(1) NOT NULL DEFAULT 1,

    PRIMARY KEY (id_horario),

    UNIQUE KEY uq_horario_profesional (
        id_profesional,
        dia_semana,
        hora_inicio
    ),

    CONSTRAINT fk_horario_profesional
        FOREIGN KEY (id_profesional)
        REFERENCES profesionales(id_profesional)
        ON UPDATE CASCADE
        ON DELETE RESTRICT

) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;


-- Bloqueos puntuales: vacaciones, descansos,
-- permisos, reuniones o días no laborables.

CREATE TABLE IF NOT EXISTS bloqueos_profesionales (
    id_bloqueo INT NOT NULL AUTO_INCREMENT,
    id_profesional INT NOT NULL,
    inicio DATETIME NOT NULL,
    fin DATETIME NOT NULL,
    motivo VARCHAR(150) DEFAULT NULL,
    activo TINYINT(1) NOT NULL DEFAULT 1,

    PRIMARY KEY (id_bloqueo),

    KEY idx_bloqueos_profesional_fecha (
        id_profesional,
        inicio,
        fin
    ),

    CONSTRAINT fk_bloqueo_profesional
        FOREIGN KEY (id_profesional)
        REFERENCES profesionales(id_profesional)
        ON UPDATE CASCADE
        ON DELETE RESTRICT

) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;


-- Relación de los servicios que puede realizar cada profesional.

CREATE TABLE IF NOT EXISTS servicios_profesionales (
    id_profesional INT NOT NULL,
    id_servicios INT NOT NULL,
    activo TINYINT(1) NOT NULL DEFAULT 1,

    PRIMARY KEY (id_profesional, id_servicios),

    CONSTRAINT fk_sp_profesional
        FOREIGN KEY (id_profesional)
        REFERENCES profesionales(id_profesional)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

    CONSTRAINT fk_sp_servicio
        FOREIGN KEY (id_servicios)
        REFERENCES servicios(id_servicios)
        ON UPDATE CASCADE
        ON DELETE RESTRICT

) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;
