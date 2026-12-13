<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Models\HorarioProfesional;
use App\Core\Request;
use App\Core\Response;
use App\Middleware\AuthMiddleware;

final class HorarioProfesionalController
{
    private HorarioProfesional $model;

    public function __construct()
    {
        $this->model = new HorarioProfesional();
    }

    // GET: consultar horarios.
    public function index(int $profesionalId): never
    {
        AuthMiddleware::requireAdmin();

        $this->ejecutar(fn() => [
            'data' => $this->model->listar($profesionalId)
        ]);
    }

    // POST: crear horario.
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
                'message' => 'Horario registrado correctamente.',
                'data' => [
                    'id_horario' => $id
                ]
            ];
        }, 201);
    }

    // PATCH: editar horario.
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
                'message' => 'Horario actualizado correctamente.'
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
                'message' => 'Estado del horario actualizado.'
            ];
        });
    }

    // Validar datos recibidos.
    private function validarDatos(
        array $input,
        bool $parcial
    ): array {

        $permitidos = [
            'dia_semana',
            'hora_inicio',
            'hora_fin'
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
                'Ingresá los datos del horario.'
            );
        }

        if (!$parcial) {

            foreach ($permitidos as $campo) {

                if (!array_key_exists($campo, $input)) {

                    throw new \InvalidArgumentException(
                        'El campo ' . $campo . ' es obligatorio.'
                    );
                }
            }
        }

        $datos = [];

        if (array_key_exists('dia_semana', $input)) {

            $dia = $input['dia_semana'];

            if (!is_int($dia) || $dia < 1 || $dia > 7) {

                throw new \InvalidArgumentException(
                    'El día debe ser un número entre 1 y 7.'
                );
            }

            $datos['dia_semana'] = $dia;
        }

        foreach (['hora_inicio', 'hora_fin'] as $campo) {

            if (array_key_exists($campo, $input)) {

                $datos[$campo] = $this->validarHora(
                    $input[$campo]
                );
            }
        }

        return $datos;
    }

    // Aceptar HH:mm o HH:mm:ss.
    private function validarHora(mixed $hora): string
    {
        if (
            !is_string($hora) ||
            !preg_match(
                '/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/D',
                $hora
            )
        ) {
            throw new \InvalidArgumentException(
                'La hora debe tener formato HH:mm o HH:mm:ss.'
            );
        }

        return strlen($hora) === 5
            ? $hora . ':00'
            : $hora;
    }

    // Manejo centralizado de respuestas y errores.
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

            if ($codigo === 1062) {

                Response::json([
                    'success' => false,
                    'message' => 'Ya existe un horario con esos datos.'
                ], 409);
            }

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
