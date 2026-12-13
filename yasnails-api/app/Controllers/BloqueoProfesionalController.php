<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Models\BloqueoProfesional;
use App\Core\Request;
use App\Core\Response;
use App\Middleware\AuthMiddleware;
use DateTimeImmutable;
use DateTimeZone;

final class BloqueoProfesionalController
{
    private BloqueoProfesional $model;

    public function __construct()
    {
        $this->model = new BloqueoProfesional();
    }

    // GET: consultar bloqueos.
    public function index(int $profesionalId): never
    {
        AuthMiddleware::requireAdmin();

        $this->ejecutar(fn() => [
            'data' => $this->model->listar($profesionalId)
        ]);
    }

    // POST: registrar bloqueo.
    public function store(int $profesionalId): never
    {
        AuthMiddleware::requireAdmin();

        $this->ejecutar(function () use ($profesionalId) {

            $datos = $this->validarDatos(
                Request::body(),
                false
            );

            $id = $this->model->crear(
                $profesionalId,
                $datos
            );

            return [
                'message' => 'Bloqueo registrado correctamente.',
                'data' => [
                    'id_bloqueo' => $id
                ]
            ];
        }, 201);
    }

    // PATCH: actualizar bloqueo.
    public function update(int $id): never
    {
        AuthMiddleware::requireAdmin();

        $this->ejecutar(function () use ($id) {

            $datos = $this->validarDatos(
                Request::body(),
                true
            );

            $this->model->actualizar($id, $datos);

            return [
                'message' => 'Bloqueo actualizado correctamente.'
            ];
        });
    }

    // PATCH: cambiar estado.
    public function estado(int $id): never
    {
        AuthMiddleware::requireAdmin();

        $this->ejecutar(function () use ($id) {

            $input = Request::body();

            $activo = $input['activo'] ?? null;

            if (!in_array($activo, [0, 1], true)) {

                throw new \InvalidArgumentException(
                    'El estado debe ser 0 o 1.'
                );
            }

            $this->model->cambiarEstado(
                $id,
                $activo
            );

            return [
                'message' => 'Estado del bloqueo actualizado.'
            ];
        });
    }

    // Validar los datos del bloqueo.
    private function validarDatos(
        array $input,
        bool $parcial
    ): array {

        $permitidos = [
            'inicio',
            'fin',
            'motivo'
        ];

        foreach (array_keys($input) as $campo) {

            if (!in_array($campo, $permitidos, true)) {

                throw new \InvalidArgumentException(
                    'Campo no permitido: ' . $campo
                );
            }
        }

        if (!$input) {

            throw new \InvalidArgumentException(
                'Ingresá los datos del bloqueo.'
            );
        }

        if (!$parcial) {

            foreach (['inicio', 'fin'] as $campo) {

                if (!array_key_exists($campo, $input)) {

                    throw new \InvalidArgumentException(
                        'El campo ' . $campo . ' es obligatorio.'
                    );
                }
            }
        }

        $datos = [];

        foreach (['inicio', 'fin'] as $campo) {

            if (array_key_exists($campo, $input)) {

                $datos[$campo] = $this->validarFecha(
                    $input[$campo]
                );
            }
        }

        if (array_key_exists('motivo', $input)) {

            $motivo = $input['motivo'];

            if ($motivo !== null && !is_string($motivo)) {

                throw new \InvalidArgumentException(
                    'El motivo debe ser un texto.'
                );
            }

            $motivo = $motivo !== null
                ? trim($motivo)
                : null;

            if (
                $motivo !== null &&
                (
                    !preg_match('//u', $motivo) ||
                    preg_match('/^.{0,150}$/usD', $motivo) !== 1
                )
            ) {
                throw new \InvalidArgumentException(
                    'El motivo debe contener hasta 150 caracteres válidos.'
                );
            }

            $datos['motivo'] = $motivo === ''
                ? null
                : $motivo;
        }

        return $datos;
    }

    // Validar fecha y hora.
    private function validarFecha(mixed $valor): string
    {
        if (!is_string($valor)) {

            throw new \InvalidArgumentException(
                'Ingresá una fecha y hora válida.'
            );
        }

        // Compatible con input datetime-local de HTML.
        $valor = str_replace('T', ' ', $valor);

        if (strlen($valor) === 16) {
            $valor .= ':00';
        }

        $timezone = new DateTimeZone(
            'America/Argentina/Buenos_Aires'
        );

        $fecha = DateTimeImmutable::createFromFormat(
            '!Y-m-d H:i:s',
            $valor,
            $timezone
        );

        if (
            !$fecha ||
            $fecha->format('Y-m-d H:i:s') !== $valor ||
            (int)$fecha->format('Y') < 1000
        ) {

            throw new \InvalidArgumentException(
                'La fecha debe tener formato YYYY-MM-DD HH:mm:ss.'
            );
        }

        return $fecha->format('Y-m-d H:i:s');
    }

    // Manejo centralizado de respuestas.
    private function ejecutar(
        callable $operacion,
        int $status = 200
    ): never {

        try {

            $resultado = $operacion();

            Response::json(
                array_merge([
                    'success' => true
                ], $resultado),
                $status
            );
        } catch (\InvalidArgumentException $e) {

            Response::json([
                'success' => false,
                'message' => $e->getMessage()
            ], 400);
        } catch (\OutOfBoundsException $e) {

            Response::json([
                'success' => false,
                'message' => $e->getMessage()
            ], 404);
        } catch (\DomainException $e) {

            Response::json([
                'success' => false,
                'message' => $e->getMessage()
            ], 409);
        } catch (\PDOException $e) {

            $codigo = (int)($e->errorInfo[1] ?? 0);

            if (in_array($codigo, [1205, 1213], true)) {

                Response::json([
                    'success' => false,
                    'message' => 'Conflicto temporal. Intentá nuevamente.'
                ], 409);
            }

            throw $e;
        }
    }
}
