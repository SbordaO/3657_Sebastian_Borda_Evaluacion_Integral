<?php

declare(strict_types=1);

namespace App\Models;

final class Servicio extends BaseModel
{
    protected string $table = 'servicios';

    protected string $primaryKey = 'id_servicios';

    protected array $schema = [
        'id_categoria' => ['int', true, false],
        'nombre' => ['string', true, false],
        'descripcion' => ['string', false, true],
        'precio' => ['decimal', false, true],
        'duracion_minutos' => ['int', true, false],
        'tiempo_preparacion_minutos' => ['int', false, false],
        'activo' => ['bool', false, false]
    ];

    protected function extraValidation(array $data): array
    {
        $errors = [];

        // Validar la duración del servicio.
        if (
            isset($data['duracion_minutos'])
            && $data['duracion_minutos'] <= 0
        ) {
            $errors['duracion_minutos'] =
                'Debe ser mayor que cero.';
        }

        // Validar el precio.
        if (
            isset($data['precio'])
            && $data['precio'] < 0
        ) {
            $errors['precio'] =
                'No puede ser negativo.';
        }

        // Validar el tiempo de preparación.
        if (isset($data['tiempo_preparacion_minutos'])) {

            $preparacion =
                $data['tiempo_preparacion_minutos'];

            if ($preparacion < 0 || $preparacion > 120) {

                $errors['tiempo_preparacion_minutos'] =
                    'Debe estar entre 0 y 120 minutos.';
            }
        }

        return $errors;
    }
}
