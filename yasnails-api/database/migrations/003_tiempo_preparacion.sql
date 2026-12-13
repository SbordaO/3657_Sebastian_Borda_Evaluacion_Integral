USE yasnails;

-- Tiempo de preparación configurable por servicio.
ALTER TABLE servicios
ADD COLUMN tiempo_preparacion_minutos INT UNSIGNED
NOT NULL DEFAULT 0
AFTER duracion_minutos;

-- Tiempo de preparación acordado al realizar una reserva.
ALTER TABLE reservas
ADD COLUMN tiempo_preparacion_minutos INT UNSIGNED
NOT NULL DEFAULT 0
AFTER fin;