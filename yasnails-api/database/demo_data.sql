USE yasnails;

-- ==========================================
-- DATOS FICTICIOS PARA DEMOSTRACIÓN ACADÉMICA
-- Ejecutar una sola vez después de las migraciones.
-- ==========================================

START TRANSACTION;

-- Profesionales ficticias.

INSERT INTO profesionales (
    nombres,
    apellidos,
    email,
    especialidad,
    activo
) VALUES (
    'Lucía',
    'Pérez',
    'lucia@example.com',
    'Manicura y pedicura',
    1
);

SET @lucia = LAST_INSERT_ID();

INSERT INTO profesionales (
    nombres,
    apellidos,
    email,
    especialidad,
    activo
) VALUES (
    'Carla',
    'Ramírez',
    'carla@example.com',
    'Uñas acrílicas',
    1
);

SET @carla = LAST_INSERT_ID();

-- Configuración de servicios.

UPDATE servicios
SET precio = 18000.00,
    tiempo_preparacion_minutos = 15
WHERE id_servicios = 1;

UPDATE servicios
SET precio = 20000.00,
    tiempo_preparacion_minutos = 15
WHERE id_servicios = 3;

-- Asignación de servicios.

INSERT INTO servicios_profesionales (
    id_profesional,
    id_servicios,
    activo
) VALUES
(@lucia, 1, 1),
(@carla, 3, 1);

-- Horarios de Lucía.

INSERT INTO horarios_profesionales (
    id_profesional,
    dia_semana,
    hora_inicio,
    hora_fin,
    activo
) VALUES
(@lucia, 1, '09:00:00', '13:00:00', 1),
(@lucia, 1, '15:00:00', '19:00:00', 1),
(@lucia, 2, '09:00:00', '13:00:00', 1),
(@lucia, 2, '15:00:00', '19:00:00', 1),
(@lucia, 3, '09:00:00', '13:00:00', 1),
(@lucia, 3, '15:00:00', '19:00:00', 1),
(@lucia, 4, '09:00:00', '13:00:00', 1),
(@lucia, 4, '15:00:00', '19:00:00', 1),
(@lucia, 5, '09:00:00', '13:00:00', 1),
(@lucia, 5, '15:00:00', '19:00:00', 1),
(@lucia, 6, '09:00:00', '13:00:00', 1);

-- Horarios de Carla.

INSERT INTO horarios_profesionales (
    id_profesional,
    dia_semana,
    hora_inicio,
    hora_fin,
    activo
) VALUES
(@carla, 1, '10:00:00', '14:00:00', 1),
(@carla, 1, '15:00:00', '20:00:00', 1),
(@carla, 2, '10:00:00', '14:00:00', 1),
(@carla, 2, '15:00:00', '20:00:00', 1),
(@carla, 3, '10:00:00', '14:00:00', 1),
(@carla, 3, '15:00:00', '20:00:00', 1),
(@carla, 4, '10:00:00', '14:00:00', 1),
(@carla, 4, '15:00:00', '20:00:00', 1),
(@carla, 5, '10:00:00', '14:00:00', 1),
(@carla, 5, '15:00:00', '20:00:00', 1),
(@carla, 6, '10:00:00', '14:00:00', 1);

COMMIT;