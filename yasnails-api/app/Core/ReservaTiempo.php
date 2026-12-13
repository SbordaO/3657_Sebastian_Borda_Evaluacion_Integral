<?php

declare(strict_types=1);

namespace App\Core;

use DateTimeImmutable;
use InvalidArgumentException;

final class ReservaTiempo
{
    public const INTERVALO_TURNOS = 30;

    public const MAX_PREPARACION = 120;

    public static function calcular(
        DateTimeImmutable $inicio,
        int $duracion,
        int $preparacion
    ): array {

        if ($duracion <= 0) {
            throw new InvalidArgumentException(
                'La duración debe ser mayor que cero.'
            );
        }

        if (
            $preparacion < 0
            || $preparacion > self::MAX_PREPARACION
        ) {
            throw new InvalidArgumentException(
                'El tiempo de preparación no es válido.'
            );
        }

        $finAtencion = $inicio->modify(
            "+{$duracion} minutes"
        );

        $finOcupacion = $finAtencion->modify(
            "+{$preparacion} minutes"
        );

        return [
            'inicio' => $inicio,
            'fin' => $finAtencion,
            'fin_ocupacion' => $finOcupacion,
            'duracion_minutos' => $duracion,
            'tiempo_preparacion_minutos' => $preparacion,
            'ocupacion_total_minutos' => $duracion + $preparacion
        ];
    }

    public static function seSuperponen(
        DateTimeImmutable $inicioA,
        DateTimeImmutable $finA,
        DateTimeImmutable $inicioB,
        DateTimeImmutable $finB
    ): bool {

        return $inicioA < $finB
            && $finA > $inicioB;
    }
}
