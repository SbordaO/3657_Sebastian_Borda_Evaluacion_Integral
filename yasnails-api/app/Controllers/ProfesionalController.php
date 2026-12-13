<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Models\Profesional;
use App\Core\Request;
use App\Core\Response;
use App\Middleware\AuthMiddleware;

final class ProfesionalController extends BaseController
{
    public function __construct()
    {
        $this->model = new Profesional();
    }


    // Listado administrativo con información de cuentas.
    public function administracion(): never
    {
        AuthMiddleware::requireAdmin();

        Response::json([
            'success' => true,
            'data' => $this->model->listarAdministracion()
        ]);
    }


    // Consultar servicios asignados.
    public function servicios(int $id): never
    {
        AuthMiddleware::requireAdmin();

        $this->validarProfesional($id);

        Response::json([
            'success' => true,
            'data' => $this->model->obtenerServicios($id)
        ]);
    }


    // Guardar servicios asignados.
    public function asignarServicios(int $id): never
    {
        AuthMiddleware::requireAdmin();

        $this->validarProfesional($id);

        $input = Request::body();

        $servicios = $input['servicios'] ?? null;

        if (!is_array($servicios) || !array_is_list($servicios)) {

            Response::json([
                'success' => false,
                'message' => 'Ingresá una lista válida de servicios.'
            ], 400);
        }

        $ids = [];

        foreach ($servicios as $servicioId) {

            if (
                !is_int($servicioId)
                || $servicioId < 1
            ) {

                Response::json([
                    'success' => false,
                    'message' => 'Identificador de servicio inválido.'
                ], 400);
            }

            $ids[] = $servicioId;
        }

        $ids = array_values(array_unique($ids));

        try {

            $this->model->guardarServicios($id, $ids);
        } catch (\DomainException $e) {

            Response::json([
                'success' => false,
                'message' => $e->getMessage()
            ], 409);
        }

        Response::json([
            'success' => true,
            'message' => 'Servicios asignados correctamente.',
            'data' => $this->model->obtenerServicios($id)
        ]);
    }


    // Crear una cuenta profesional.
    public function crearCuenta(int $id): never
    {
        AuthMiddleware::requireAdmin();

        $this->validarProfesional($id);

        $input = Request::body();

        $email = strtolower(
            trim((string)($input['email'] ?? ''))
        );

        $password = $input['password'] ?? null;

        if (
            !filter_var($email, FILTER_VALIDATE_EMAIL)
            || strlen($email) > 150
        ) {

            Response::json([
                'success' => false,
                'message' => 'Ingresá un correo válido.'
            ], 400);
        }

        $this->validarPassword($password);

        try {

            $userId = $this->model->crearCuenta(
                $id,
                $email,
                $password
            );
        } catch (\DomainException $e) {

            Response::json([
                'success' => false,
                'message' => $e->getMessage()
            ], 409);
        } catch (\PDOException $e) {

            if ((int)($e->errorInfo[1] ?? 0) === 1062) {

                Response::json([
                    'success' => false,
                    'message' => 'El correo o la cuenta ya existen.'
                ], 409);
            }

            throw $e;
        }

        Response::json([
            'success' => true,
            'message' => 'Cuenta profesional creada correctamente.',
            'data' => [
                'id_usuario' => $userId,
                'id_profesional' => $id,
                'email' => $email,
                'rol' => 'profesional'
            ]
        ], 201);
    }


    // Restablecer contraseña.
    public function cambiarPassword(int $id): never
    {
        AuthMiddleware::requireAdmin();

        $this->validarProfesional($id);

        $input = Request::body();

        $password = $input['password'] ?? null;

        $this->validarPassword($password);

        if (!$this->model->cambiarPassword($id, $password)) {

            Response::json([
                'success' => false,
                'message' => 'La profesional no tiene una cuenta.'
            ], 404);
        }

        Response::json([
            'success' => true,
            'message' => 'Contraseña actualizada. Las sesiones anteriores fueron revocadas.'
        ]);
    }


    // Estado de la cuenta.
    public function estadoCuenta(int $id): never
    {
        AuthMiddleware::requireAdmin();

        $this->validarProfesional($id);

        $activo = $this->obtenerEstado();

        if (!$this->model->cambiarEstadoCuenta($id, $activo)) {

            Response::json([
                'success' => false,
                'message' => 'No se pudo cambiar el estado de la cuenta.'
            ], 409);
        }

        Response::json([
            'success' => true,
            'message' => 'Estado de la cuenta actualizado.'
        ]);
    }


    // Estado laboral de la profesional.
    public function estadoProfesional(int $id): never
    {
        AuthMiddleware::requireAdmin();

        $this->validarProfesional($id);

        $activo = $this->obtenerEstado();

        try {

            $this->model->cambiarEstadoProfesional(
                $id,
                $activo
            );
        } catch (\DomainException $e) {

            Response::json([
                'success' => false,
                'message' => $e->getMessage()
            ], 409);
        }

        Response::json([
            'success' => true,
            'message' => 'Estado de la profesional actualizado.'
        ]);
    }


    // Validar existencia.
    private function validarProfesional(int $id): void
    {
        if (
            $id < 1
            || !$this->model->existeProfesional($id)
        ) {

            Response::json([
                'success' => false,
                'message' => 'Profesional no encontrada.'
            ], 404);
        }
    }


    // Validar contraseña.
    private function validarPassword(mixed $password): void
    {
        if (
            !is_string($password)
            || strlen($password) < 10
            || strlen($password) > 72
            || str_contains($password, "\0")
        ) {

            Response::json([
                'success' => false,
                'message' => 'La contraseña debe tener entre 10 y 72 bytes válidos.'
            ], 400);
        }
    }


    // Validar estado recibido.
    private function obtenerEstado(): int
    {
        $input = Request::body();

        $activo = $input['activo'] ?? null;

        if (!in_array($activo, [0, 1], true)) {

            Response::json([
                'success' => false,
                'message' => 'El estado debe ser 0 o 1.'
            ], 400);
        }

        return $activo;
    }
}
