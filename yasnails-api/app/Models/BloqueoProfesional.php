<?php

declare(strict_types=1);

namespace App\Models;

use App\Core\Database;
use PDO;
use DomainException;
use OutOfBoundsException;
use DateTimeImmutable;
use DateTimeZone;
use Throwable;

final class BloqueoProfesional
{
    // Listar bloqueos de una profesional.
    public function listar(int $profesionalId): array
    {
        $pdo = Database::connection();

        $this->validarProfesional($pdo, $profesionalId);

        $query = $pdo->prepare(
            'SELECT *
             FROM bloqueos_profesionales
             WHERE id_profesional = ?
             ORDER BY inicio DESC'
        );

        $query->execute([$profesionalId]);

        return $query->fetchAll(PDO::FETCH_ASSOC);
    }

    // Registrar bloqueo.
    public function crear(int $profesionalId, array $datos): int
    {
        return $this->guardar(
            $profesionalId,
            null,
            $datos
        );
    }

    // Actualizar bloqueo.
    public function actualizar(int $id, array $datos): int
    {
        $pdo = Database::connection();

        $bloqueo = $this->buscar($pdo, $id);

        return $this->guardar(
            (int)$bloqueo['id_profesional'],
            $id,
            $datos
        );
    }

    // Activar o desactivar bloqueo.
    public function cambiarEstado(int $id, int $activo): void
    {
        $this->actualizar($id, [
            'activo' => $activo
        ]);
    }

    // Guardar cambios mediante transacción.
    private function guardar(
        int $profesionalId,
        ?int $id,
        array $datos
    ): int {

        $pdo = Database::connection();

        try {

            $pdo->beginTransaction();

            $this->validarProfesional(
                $pdo,
                $profesionalId,
                true
            );

            $actual = $id !== null
                ? $this->buscar($pdo, $id, true)
                : [];

            $bloqueo = array_replace([
                'inicio' => null,
                'fin' => null,
                'motivo' => null,
                'activo' => 1
            ], $actual, $datos);

            $inicio = $bloqueo['inicio'];
            $fin = $bloqueo['fin'];
            $motivo = $bloqueo['motivo'];
            $activo = (int)$bloqueo['activo'];

            if (
                !is_string($inicio) ||
                !is_string($fin) ||
                $inicio >= $fin
            ) {
                throw new \InvalidArgumentException(
                    'El rango de fechas no es válido.'
                );
            }

            if ($activo === 1) {

                $timezone = new DateTimeZone(
                    'America/Argentina/Buenos_Aires'
                );

                $ahora = new DateTimeImmutable(
                    'now',
                    $timezone
                );

                if ($fin <= $ahora->format('Y-m-d H:i:s')) {

                    throw new DomainException(
                        'No se puede crear o activar un bloqueo finalizado.'
                    );
                }

                $this->validarSuperposicion(
                    $pdo,
                    $profesionalId,
                    $id,
                    $inicio,
                    $fin
                );

                $this->validarReservas(
                    $pdo,
                    $profesionalId,
                    $inicio,
                    $fin
                );
            }

            if ($id === null) {

                $query = $pdo->prepare(
                    'INSERT INTO bloqueos_profesionales (
                        id_profesional,
                        inicio,
                        fin,
                        motivo,
                        activo
                    )
                    VALUES (?, ?, ?, ?, ?)'
                );

                $query->execute([
                    $profesionalId,
                    $inicio,
                    $fin,
                    $motivo,
                    $activo
                ]);

                $id = (int)$pdo->lastInsertId();
            } else {

                $query = $pdo->prepare(
                    'UPDATE bloqueos_profesionales
                     SET inicio = ?,
                         fin = ?,
                         motivo = ?,
                         activo = ?
                     WHERE id_bloqueo = ?'
                );

                $query->execute([
                    $inicio,
                    $fin,
                    $motivo,
                    $activo,
                    $id
                ]);
            }

            $pdo->commit();

            return $id;
        } catch (Throwable $e) {

            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }

            throw $e;
        }
    }

    // Validar existencia de profesional.
    private function validarProfesional(
        PDO $pdo,
        int $id,
        bool $lock = false
    ): void {

        $sql = 'SELECT id_profesional
                FROM profesionales
                WHERE id_profesional = ?';

        if ($lock) {
            $sql .= ' FOR UPDATE';
        }

        $query = $pdo->prepare($sql);

        $query->execute([$id]);

        if (!$query->fetchColumn()) {

            throw new OutOfBoundsException(
                'Profesional no encontrada.'
            );
        }
    }

    // Buscar bloqueo.
    private function buscar(
        PDO $pdo,
        int $id,
        bool $lock = false
    ): array {

        $sql = 'SELECT *
                FROM bloqueos_profesionales
                WHERE id_bloqueo = ?';

        if ($lock) {
            $sql .= ' FOR UPDATE';
        }

        $query = $pdo->prepare($sql);

        $query->execute([$id]);

        $bloqueo = $query->fetch(PDO::FETCH_ASSOC);

        if (!$bloqueo) {

            throw new OutOfBoundsException(
                'Bloqueo no encontrado.'
            );
        }

        return $bloqueo;
    }

    // Validar superposición con otros bloqueos.
    private function validarSuperposicion(
        PDO $pdo,
        int $profesionalId,
        ?int $id,
        string $inicio,
        string $fin
    ): void {

        $sql = 'SELECT id_bloqueo
                FROM bloqueos_profesionales
                WHERE id_profesional = ?
                AND activo = 1
                AND inicio < ?
                AND fin > ?';

        $params = [
            $profesionalId,
            $fin,
            $inicio
        ];

        if ($id !== null) {

            $sql .= ' AND id_bloqueo <> ?';

            $params[] = $id;
        }

        $sql .= ' LIMIT 1 FOR UPDATE';

        $query = $pdo->prepare($sql);

        $query->execute($params);

        if ($query->fetchColumn()) {

            throw new DomainException(
                'El bloqueo se superpone con otro bloqueo activo.'
            );
        }
    }

    // Proteger las reservas y sus tiempos de preparación.
    private function validarReservas(
        PDO $pdo,
        int $profesionalId,
        string $inicio,
        string $fin
    ): void {

        $timezone = new DateTimeZone(
            'America/Argentina/Buenos_Aires'
        );

        $ahora = new DateTimeImmutable(
            'now',
            $timezone
        );

        $query = $pdo->prepare(
            "SELECT id_reserva
         FROM reservas
         WHERE id_profesional = ?
         AND estado IN (
             'pendiente',
             'confirmada',
             'completada'
         )
         AND DATE_ADD(
             fin,
             INTERVAL tiempo_preparacion_minutos MINUTE
         ) > ?
         AND inicio < ?
         AND DATE_ADD(
             fin,
             INTERVAL tiempo_preparacion_minutos MINUTE
         ) > ?
         LIMIT 1 FOR UPDATE"
        );

        $query->execute([
            $profesionalId,
            $ahora->format('Y-m-d H:i:s'),
            $fin,
            $inicio
        ]);

        $reservaId = $query->fetchColumn();

        if ($reservaId) {

            throw new DomainException(
                'El bloqueo afecta a la atención o preparación '
                    . 'de la reserva vigente #' . $reservaId . '.'
            );
        }
    }
}
