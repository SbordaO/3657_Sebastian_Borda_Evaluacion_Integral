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

final class HorarioProfesional
{
    // Consultar los horarios de una profesional.
    public function listar(int $profesionalId): array
    {
        $pdo = Database::connection();

        $this->validarProfesional($pdo, $profesionalId);

        $query = $pdo->prepare(
            'SELECT *
             FROM horarios_profesionales
             WHERE id_profesional = ?
             ORDER BY dia_semana, hora_inicio'
        );

        $query->execute([$profesionalId]);

        return $query->fetchAll(PDO::FETCH_ASSOC);
    }

    // Registrar un horario laboral.
    public function crear(int $profesionalId, array $datos): int
    {
        return $this->guardar(
            $profesionalId,
            null,
            $datos
        );
    }

    // Actualizar un horario existente.
    public function actualizar(int $id, array $datos): int
    {
        $pdo = Database::connection();

        $horario = $this->buscar($pdo, $id);

        return $this->guardar(
            (int)$horario['id_profesional'],
            $id,
            $datos
        );
    }

    // Activar o desactivar un horario.
    public function cambiarEstado(int $id, int $activo): void
    {
        $this->actualizar($id, [
            'activo' => $activo
        ]);
    }

    // Operación principal con transacción.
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

            $horario = array_replace([
                'dia_semana' => null,
                'hora_inicio' => null,
                'hora_fin' => null,
                'activo' => 1
            ], $actual, $datos);

            $dia = (int)$horario['dia_semana'];
            $inicio = $horario['hora_inicio'];
            $fin = $horario['hora_fin'];
            $activo = (int)$horario['activo'];

            if (
                $dia < 1 ||
                $dia > 7 ||
                !is_string($inicio) ||
                !is_string($fin) ||
                $inicio >= $fin
            ) {
                throw new \InvalidArgumentException(
                    'El día o el rango horario no es válido.'
                );
            }

            // Validar superposición de horarios activos.
            if ($activo === 1) {

                $this->validarSuperposicion(
                    $pdo,
                    $profesionalId,
                    $id,
                    $dia,
                    $inicio,
                    $fin
                );
            }

            if ($id === null) {

                $query = $pdo->prepare(
                    'INSERT INTO horarios_profesionales (
                        id_profesional,
                        dia_semana,
                        hora_inicio,
                        hora_fin,
                        activo
                    )
                    VALUES (?, ?, ?, ?, ?)'
                );

                $query->execute([
                    $profesionalId,
                    $dia,
                    $inicio,
                    $fin,
                    $activo
                ]);

                $id = (int)$pdo->lastInsertId();
            } else {

                $query = $pdo->prepare(
                    'UPDATE horarios_profesionales
                     SET dia_semana = ?,
                         hora_inicio = ?,
                         hora_fin = ?,
                         activo = ?
                     WHERE id_horario = ?'
                );

                $query->execute([
                    $dia,
                    $inicio,
                    $fin,
                    $activo,
                    $id
                ]);
            }

            // Comprobar que ninguna reserva vigente
            // quede fuera de los horarios laborales.
            $this->validarReservas(
                $pdo,
                $profesionalId
            );

            $pdo->commit();

            return $id;
        } catch (Throwable $e) {

            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }

            throw $e;
        }
    }

    // Validar que la profesional exista.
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

    // Buscar un horario por ID.
    private function buscar(
        PDO $pdo,
        int $id,
        bool $lock = false
    ): array {

        $sql = 'SELECT *
                FROM horarios_profesionales
                WHERE id_horario = ?';

        if ($lock) {
            $sql .= ' FOR UPDATE';
        }

        $query = $pdo->prepare($sql);

        $query->execute([$id]);

        $horario = $query->fetch(PDO::FETCH_ASSOC);

        if (!$horario) {

            throw new OutOfBoundsException(
                'Horario no encontrado.'
            );
        }

        return $horario;
    }

    // Detectar horarios superpuestos.
    private function validarSuperposicion(
        PDO $pdo,
        int $profesionalId,
        ?int $id,
        int $dia,
        string $inicio,
        string $fin
    ): void {

        $sql = 'SELECT id_horario
                FROM horarios_profesionales
                WHERE id_profesional = ?
                AND dia_semana = ?
                AND activo = 1
                AND hora_inicio < ?
                AND hora_fin > ?';

        $params = [
            $profesionalId,
            $dia,
            $fin,
            $inicio
        ];

        if ($id !== null) {

            $sql .= ' AND id_horario <> ?';

            $params[] = $id;
        }

        $sql .= ' LIMIT 1 FOR UPDATE';

        $query = $pdo->prepare($sql);

        $query->execute($params);

        if ($query->fetchColumn()) {

            throw new DomainException(
                'El horario se superpone con otro horario activo.'
            );
        }
    }

    // Proteger las reservas vigentes y su tiempo de preparación.
    private function validarReservas(
        PDO $pdo,
        int $profesionalId
    ): void {

        $timezone = new DateTimeZone(
            'America/Argentina/Buenos_Aires'
        );

        $ahora = new DateTimeImmutable(
            'now',
            $timezone
        );

        $query = $pdo->prepare(
            "SELECT
            id_reserva,
            inicio,
            DATE_ADD(
                fin,
                INTERVAL tiempo_preparacion_minutos MINUTE
            ) AS fin_ocupacion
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
         FOR UPDATE"
        );

        $query->execute([
            $profesionalId,
            $ahora->format('Y-m-d H:i:s')
        ]);

        $reservas = $query->fetchAll(PDO::FETCH_ASSOC);

        $check = $pdo->prepare(
            'SELECT id_horario
         FROM horarios_profesionales
         WHERE id_profesional = ?
         AND dia_semana = ?
         AND activo = 1
         AND hora_inicio <= ?
         AND hora_fin >= ?
         LIMIT 1 FOR UPDATE'
        );

        foreach ($reservas as $reserva) {

            $inicio = new DateTimeImmutable(
                $reserva['inicio'],
                $timezone
            );

            $finOcupacion = new DateTimeImmutable(
                $reserva['fin_ocupacion'],
                $timezone
            );

            if (
                $inicio->format('Y-m-d') !==
                $finOcupacion->format('Y-m-d')
            ) {
                throw new DomainException(
                    'Existe una reserva cuya ocupación abarca más de un día.'
                );
            }

            $check->execute([
                $profesionalId,
                (int)$inicio->format('N'),
                $inicio->format('H:i:s'),
                $finOcupacion->format('H:i:s')
            ]);

            $cubierta = $check->fetchColumn();

            $check->closeCursor();

            if (!$cubierta) {

                throw new DomainException(
                    'La modificación dejaría fuera del horario laboral '
                        . 'la atención o preparación de la reserva #'
                        . $reserva['id_reserva'] . '.'
                );
            }
        }
    }
}
