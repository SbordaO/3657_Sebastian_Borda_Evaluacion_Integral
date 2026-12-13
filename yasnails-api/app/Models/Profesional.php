<?php

declare(strict_types=1);

namespace App\Models;

use App\Core\Database;
use PDO;

final class Profesional extends BaseModel
{
    protected string $table = 'profesionales';

    protected string $primaryKey = 'id_profesional';

    protected array $schema = [
        'nombres' => ['string', true, false],
        'apellidos' => ['string', true, false],
        'email' => ['email', false, true],
        'especialidad' => ['string', false, true],
        'activo' => ['bool', false, false]
    ];


    // Consultar profesionales y sus cuentas de acceso.
    public function listarAdministracion(): array
    {
        $pdo = Database::connection();

        $query = $pdo->query(
            "SELECT
                p.id_profesional,
                p.nombres,
                p.apellidos,
                p.email,
                p.especialidad,
                p.activo,
                u.id_usuario,
                u.email AS email_cuenta,
                u.activo AS cuenta_activa
             FROM profesionales p
             LEFT JOIN usuarios u
                ON u.id_profesional = p.id_profesional
                AND u.rol = 'profesional'
             ORDER BY p.nombres, p.apellidos"
        );

        return $query->fetchAll(PDO::FETCH_ASSOC);
    }


    // Consultar los servicios de una profesional.
    public function obtenerServicios(int $id): array
    {
        $pdo = Database::connection();

        $query = $pdo->prepare(
            "SELECT
                s.id_servicios,
                s.nombre,
                s.duracion_minutos,
                s.precio,
                s.activo AS servicio_activo,
                COALESCE(sp.activo, 0) AS asignado
             FROM servicios s
             LEFT JOIN servicios_profesionales sp
                ON sp.id_servicios = s.id_servicios
                AND sp.id_profesional = ?
             ORDER BY s.nombre"
        );

        $query->execute([$id]);

        return $query->fetchAll(PDO::FETCH_ASSOC);
    }


    // Comprobar existencia de una profesional.
    public function existeProfesional(int $id): bool
    {
        $query = Database::connection()->prepare(
            'SELECT id_profesional
             FROM profesionales
             WHERE id_profesional = ?'
        );

        $query->execute([$id]);

        return (bool)$query->fetchColumn();
    }


    // Actualizar los servicios asignados.
    public function guardarServicios(
        int $id,
        array $servicios
    ): void {

        $pdo = Database::connection();

        try {

            $pdo->beginTransaction();

            // Bloquear la profesional durante la operación.
            $lock = $pdo->prepare(
                'SELECT id_profesional
                 FROM profesionales
                 WHERE id_profesional = ?
                 FOR UPDATE'
            );

            $lock->execute([$id]);

            if (!$lock->fetchColumn()) {

                throw new \DomainException(
                    'La profesional no existe.'
                );
            }

            // Validar todos los servicios recibidos.
            $check = $pdo->prepare(
                'SELECT id_servicios
                 FROM servicios
                 WHERE id_servicios = ?
                 AND activo = 1'
            );

            foreach ($servicios as $servicioId) {

                $check->execute([$servicioId]);

                if (!$check->fetchColumn()) {

                    throw new \DomainException(
                        'Uno de los servicios no existe o está inactivo.'
                    );
                }
            }

            // Desactivar las asignaciones anteriores.
            $disable = $pdo->prepare(
                'UPDATE servicios_profesionales
                 SET activo = 0
                 WHERE id_profesional = ?'
            );

            $disable->execute([$id]);

            // Crear o reactivar las asignaciones seleccionadas.
            $assign = $pdo->prepare(
                'INSERT INTO servicios_profesionales
                    (id_profesional, id_servicios, activo)
                 VALUES (?, ?, 1)
                 ON DUPLICATE KEY UPDATE activo = 1'
            );

            foreach ($servicios as $servicioId) {

                $assign->execute([
                    $id,
                    $servicioId
                ]);
            }

            $pdo->commit();
        } catch (\Throwable $e) {

            if ($pdo->inTransaction()) {

                $pdo->rollBack();
            }

            throw $e;
        }
    }


    // Crear cuenta de acceso profesional.
    public function crearCuenta(
        int $id,
        string $email,
        string $password
    ): int {

        $pdo = Database::connection();

        try {

            $pdo->beginTransaction();

            $query = $pdo->prepare(
                'SELECT nombres, apellidos, activo
                 FROM profesionales
                 WHERE id_profesional = ?
                 FOR UPDATE'
            );

            $query->execute([$id]);

            $professional = $query->fetch(PDO::FETCH_ASSOC);

            if (!$professional) {

                throw new \DomainException(
                    'La profesional no existe.'
                );
            }

            if ((int)$professional['activo'] !== 1) {

                throw new \DomainException(
                    'La profesional está inactiva.'
                );
            }

            $check = $pdo->prepare(
                'SELECT id_usuario
                 FROM usuarios
                 WHERE id_profesional = ?
                    OR email = ?
                 LIMIT 1'
            );

            $check->execute([$id, $email]);

            if ($check->fetch()) {

                throw new \DomainException(
                    'La profesional ya tiene una cuenta o el correo está registrado.'
                );
            }

            $insert = $pdo->prepare(
                "INSERT INTO usuarios (
                    nombre,
                    email,
                    password_hash,
                    rol,
                    id_profesional,
                    activo
                 )
                 VALUES (?, ?, ?, 'profesional', ?, 1)"
            );

            $insert->execute([
                trim(
                    $professional['nombres'] . ' ' .
                        $professional['apellidos']
                ),
                $email,
                password_hash($password, PASSWORD_DEFAULT),
                $id
            ]);

            $userId = (int)$pdo->lastInsertId();

            $pdo->commit();

            return $userId;
        } catch (\Throwable $e) {

            if ($pdo->inTransaction()) {

                $pdo->rollBack();
            }

            throw $e;
        }
    }


    // Restablecer contraseña y revocar sesiones.
    public function cambiarPassword(
        int $id,
        string $password
    ): bool {

        $query = Database::connection()->prepare(
            "UPDATE usuarios
             SET password_hash = ?,
                 token_version = token_version + 1
             WHERE id_profesional = ?
             AND rol = 'profesional'"
        );

        $query->execute([
            password_hash($password, PASSWORD_DEFAULT),
            $id
        ]);

        return $query->rowCount() > 0;
    }


    // Activar o desactivar la cuenta de acceso.
    public function cambiarEstadoCuenta(
        int $id,
        int $activo
    ): bool {

        $pdo = Database::connection();

        $query = $pdo->prepare(
            "UPDATE usuarios u
             INNER JOIN profesionales p
                ON p.id_profesional = u.id_profesional
             SET u.activo = ?,
                 u.token_version = u.token_version + 1
             WHERE u.id_profesional = ?
             AND u.rol = 'profesional'
             AND (? = 0 OR p.activo = 1)"
        );

        $query->execute([
            $activo,
            $id,
            $activo
        ]);

        return $query->rowCount() > 0;
    }


    // Activar o desactivar a una profesional.
    public function cambiarEstadoProfesional(
        int $id,
        int $activo
    ): void {

        $pdo = Database::connection();

        try {

            $pdo->beginTransaction();

            $lock = $pdo->prepare(
                'SELECT id_profesional
                 FROM profesionales
                 WHERE id_profesional = ?
                 FOR UPDATE'
            );

            $lock->execute([$id]);

            if (!$lock->fetchColumn()) {

                throw new \DomainException(
                    'La profesional no existe.'
                );
            }

            if ($activo === 0) {

                $timezone = new \DateTimeZone(
                    'America/Argentina/Buenos_Aires'
                );

                $now = new \DateTimeImmutable(
                    'now',
                    $timezone
                );

                $check = $pdo->prepare(
                    "SELECT COUNT(*)
                    FROM reservas
                    WHERE id_profesional = ?
                    AND DATE_ADD(
                        fin,
                        INTERVAL tiempo_preparacion_minutos MINUTE
                    ) > ?
                    AND estado IN (
                        'pendiente',
                        'confirmada',
                        'completada'
                    )"
                );

                $check->execute([
                    $id,
                    $now->format('Y-m-d H:i:s')
                ]);

                if ((int)$check->fetchColumn() > 0) {

                    throw new \DomainException(
                        'La profesional tiene reservas o tiempos de preparación que aún no finalizaron.'
                    );
                }
            }

            $update = $pdo->prepare(
                'UPDATE profesionales
                 SET activo = ?
                 WHERE id_profesional = ?'
            );

            $update->execute([
                $activo,
                $id
            ]);

            // Si deja de trabajar, revocar su acceso.
            if ($activo === 0) {

                $account = $pdo->prepare(
                    "UPDATE usuarios
                     SET activo = 0,
                         token_version = token_version + 1
                     WHERE id_profesional = ?
                     AND rol = 'profesional'"
                );

                $account->execute([$id]);
            }

            $pdo->commit();
        } catch (\Throwable $e) {

            if ($pdo->inTransaction()) {

                $pdo->rollBack();
            }

            throw $e;
        }
    }
}
