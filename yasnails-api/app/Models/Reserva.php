<?php

declare(strict_types=1);

namespace App\Models;

use App\Core\Database;

final class Reserva extends BaseModel
{
    protected string $table = 'reservas';

    protected string $primaryKey = 'id_reserva';

    protected array $schema = [
        'id_cliente' => ['int', true, false],
        'id_profesional' => ['int', true, false],
        'id_servicio' => ['int', true, false],
        'inicio' => ['datetime', true, false],
        'fin' => ['datetime', true, false],
        'tiempo_preparacion_minutos' => ['int', false, false],
        'precio_acordado' => ['decimal', true, false],
        'estado' => ['string', true, false],
        'observaciones' => ['string', false, true]
    ];


    protected function extraValidation(array $data): array
    {
        $e = [];

        if (
            isset($data['inicio'], $data['fin'])
            && strtotime($data['fin']) <= strtotime($data['inicio'])
        ) {
            $e['fin'] = 'Debe ser posterior al inicio.';
        }

        if (
            isset($data['precio_acordado'])
            && $data['precio_acordado'] < 0
        ) {
            $e['precio_acordado'] = 'No puede ser negativo.';
        }

        if (
            isset($data['tiempo_preparacion_minutos'])
            && (
                $data['tiempo_preparacion_minutos'] < 0
                || $data['tiempo_preparacion_minutos'] > 120
            )
        ) {
            $e['tiempo_preparacion_minutos'] =
                'Debe estar entre 0 y 120 minutos.';
        }

        if (
            isset($data['estado'])
            && !in_array(
                $data['estado'],
                [
                    'pendiente',
                    'confirmada',
                    'completada',
                    'cancelada'
                ],
                true
            )
        ) {
            $e['estado'] = 'Estado no válido.';
        }

        return $e;
    }


    // Cancela únicamente una reserva propia y permitida.

    public function cancelarPorCliente(
        int $reservaId,
        int $clienteId,
        string $ahora,
        string $limite
    ): bool {

        $pdo = Database::connection();

        $query = $pdo->prepare(
            "UPDATE reservas
             SET estado = 'cancelada'
             WHERE id_reserva = ?
               AND id_cliente = ?
               AND inicio > ?
               AND (
                   estado = 'pendiente'
                   OR (
                       estado = 'confirmada'
                       AND inicio >= ?
                   )
               )"
        );

        $query->execute([
            $reservaId,
            $clienteId,
            $ahora,
            $limite
        ]);

        return $query->rowCount() === 1;
    }

    public function confirmarReserva(
        int $reservaId,
        ?int $profesionalId = null
    ): bool {

        $pdo = Database::connection();

        $sql = "UPDATE reservas
            SET estado = 'confirmada'
            WHERE id_reserva = ?
              AND estado = 'pendiente'";

        $params = [$reservaId];

        // La profesional solo puede confirmar
        // sus propias reservas.

        if ($profesionalId !== null) {

            $sql .= ' AND id_profesional = ?';

            $params[] = $profesionalId;
        }

        $query = $pdo->prepare($sql);

        $query->execute($params);

        return $query->rowCount() === 1;
    }

    public function completarReserva(
        int $reservaId,
        string $ahora,
        ?int $profesionalId = null
    ): bool {

        $pdo = Database::connection();

        $sql = "UPDATE reservas
            SET estado = 'completada'
            WHERE id_reserva = ?
              AND estado = 'confirmada'
              AND fin <= ?";

        $params = [
            $reservaId,
            $ahora
        ];

        // Si es una profesional, solo puede
        // completar sus propias reservas.

        if ($profesionalId !== null) {

            $sql .= ' AND id_profesional = ?';

            $params[] = $profesionalId;
        }

        $query = $pdo->prepare($sql);

        $query->execute($params);

        return $query->rowCount() === 1;
    }
    public function cancelarPorAdmin(
        int $reservaId
    ): bool {

        $pdo = Database::connection();

        $query = $pdo->prepare(
            "UPDATE reservas
         SET estado = 'cancelada'
         WHERE id_reserva = ?
           AND estado IN (
               'pendiente',
               'confirmada'
           )"
        );

        $query->execute([
            $reservaId
        ]);

        return $query->rowCount() === 1;
    }
}
