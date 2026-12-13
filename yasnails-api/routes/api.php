<?php

declare(strict_types=1);

use App\Core\Response;
use App\Controllers\AuthController;
use App\Controllers\CategoriaController;
use App\Controllers\ServicioController;
use App\Controllers\ClienteController;
use App\Controllers\ProfesionalController;
use App\Controllers\ReservaController;
use App\Controllers\PagoController;
use App\Middleware\AuthMiddleware;
use App\Controllers\HorarioProfesionalController;
use App\Controllers\BloqueoProfesionalController;


// ==========================================
// CONFIGURACIÓN DE LA SOLICITUD
// ==========================================

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

$uri = parse_url(
    $_SERVER['REQUEST_URI'] ?? '/',
    PHP_URL_PATH
) ?: '/';

$base = rtrim(
    str_replace(
        '\\',
        '/',
        dirname($_SERVER['SCRIPT_NAME'] ?? '/')
    ),
    '/'
);

if (
    $base !== ''
    && $base !== '/'
    && str_starts_with($uri, $base)
) {
    $uri = substr($uri, strlen($base));
}

$uri = '/' . trim($uri, '/');


// ==========================================
// ESTADO DE LA API
// ==========================================

if ($uri === '/' && $method === 'GET') {

    Response::json([
        'success' => true,
        'message' => 'Yas Nails API MVC funcionando.',
        'version' => '1.2'
    ]);
}


// ==========================================
// AUTENTICACIÓN
// ==========================================

if (
    preg_match(
        '#^/api/auth/(register|login|logout|me)$#',
        $uri,
        $authMatch
    )
) {

    $authController = new AuthController();

    $authAction = $authMatch[1];

    if ($authAction === 'register' && $method === 'POST') {
        $authController->register();
    }

    if ($authAction === 'login' && $method === 'POST') {
        $authController->login();
    }

    if ($authAction === 'logout' && $method === 'POST') {
        $authController->logout();
    }

    if ($authAction === 'me' && $method === 'GET') {
        $authController->me();
    }

    Response::json([
        'success' => false,
        'message' => 'Método no permitido para este endpoint.'
    ], 405);
}


// ==========================================
// RUTAS ESPECIALES DE RESERVAS
// ==========================================

// Disponibilidad pública.

if ($uri === '/api/reservas/disponibilidad') {

    if ($method !== 'GET') {

        Response::json([
            'success' => false,
            'message' => 'Método no permitido.'
        ], 405);
    }

    (new ReservaController())->disponibilidad();
}


// Reservas del cliente autenticado.

if ($uri === '/api/reservas/mis-reservas') {

    if ($method !== 'GET') {

        Response::json([
            'success' => false,
            'message' => 'Método no permitido.'
        ], 405);
    }

    (new ReservaController())->misReservas();
}


// Agenda de la profesional autenticada.

if ($uri === '/api/reservas/mi-agenda') {

    if ($method !== 'GET') {

        Response::json([
            'success' => false,
            'message' => 'Método no permitido.'
        ], 405);
    }

    (new ReservaController())->miAgenda();
}


// Cancelación de una reserva propia.

if ($uri === '/api/reservas/cancelar') {

    if ($method !== 'POST') {

        Response::json([
            'success' => false,
            'message' => 'Método no permitido.'
        ], 405);
    }

    (new ReservaController())->cancelar();
}


// Creación de reservas por clientes.

if ($uri === '/api/reservas' && $method === 'POST') {

    (new ReservaController())->store();
}

// Confirmar una reserva como administrador.

if ($uri === '/api/reservas/confirmar') {

    if ($method !== 'POST') {

        Response::json([
            'success' => false,
            'message' => 'Método no permitido.'
        ], 405);
    }

    (new ReservaController())->confirmar();
}

// Confirmar una reserva como profesional.

if ($uri === '/api/reservas/confirmar-profesional') {

    if ($method !== 'POST') {

        Response::json([
            'success' => false,
            'message' => 'Método no permitido.'
        ], 405);
    }

    (new ReservaController())->confirmarProfesional();
}

// Completar una reserva como profesional.

if ($uri === '/api/reservas/completar') {

    if ($method !== 'POST') {

        Response::json([
            'success' => false,
            'message' => 'Método no permitido.'
        ], 405);
    }

    (new ReservaController())->completar();
}


// Gestión administrativa de estados.

if ($uri === '/api/reservas/gestionar') {

    if ($method !== 'POST') {

        Response::json([
            'success' => false,
            'message' => 'Método no permitido.'
        ], 405);
    }

    (new ReservaController())->gestionar();
}

// ==========================================
// GESTIÓN ADMINISTRATIVA DE PROFESIONALES
// ==========================================

if ($uri === '/api/profesionales/administracion') {

    AuthMiddleware::requireAdmin();

    if ($method !== 'GET') {

        Response::json([
            'success' => false,
            'message' => 'Método no permitido.'
        ], 405);
    }

    (new ProfesionalController())->administracion();
}


if (
    preg_match(
        '#^/api/profesionales/(\d+)/(servicios|cuenta|password|estado-cuenta|estado)$#',
        $uri,
        $professionalMatch
    )
) {

    AuthMiddleware::requireAdmin();

    $professionalId = (int)$professionalMatch[1];

    $operation = $professionalMatch[2];

    $controller = new ProfesionalController();


    if ($operation === 'servicios') {

        if ($method === 'GET') {

            $controller->servicios($professionalId);
        }

        if ($method === 'PUT') {

            $controller->asignarServicios($professionalId);
        }
    }


    if ($operation === 'cuenta' && $method === 'POST') {

        $controller->crearCuenta($professionalId);
    }


    if ($operation === 'password' && $method === 'PATCH') {

        $controller->cambiarPassword($professionalId);
    }


    if ($operation === 'estado-cuenta' && $method === 'PATCH') {

        $controller->estadoCuenta($professionalId);
    }


    if ($operation === 'estado' && $method === 'PATCH') {

        $controller->estadoProfesional($professionalId);
    }


    Response::json([
        'success' => false,
        'message' => 'Método no permitido.'
    ], 405);
}

// ==========================================
// HORARIOS Y BLOQUEOS PROFESIONALES
// ==========================================

// Consultar y registrar horarios o bloqueos.

if (
    preg_match(
        '#^/api/profesionales/(\d+)/(horarios|bloqueos)$#',
        $uri,
        $agendaMatch
    )
) {

    AuthMiddleware::requireAdmin();

    $profesionalId = (int)$agendaMatch[1];

    $resourceAgenda = $agendaMatch[2];

    $controller = $resourceAgenda === 'horarios'
        ? new HorarioProfesionalController()
        : new BloqueoProfesionalController();

    if ($method === 'GET') {

        $controller->index($profesionalId);
    }

    if ($method === 'POST') {

        $controller->store($profesionalId);
    }

    Response::json([
        'success' => false,
        'message' => 'Método no permitido.'
    ], 405);
}


// Actualizar horarios o bloqueos existentes.

if (
    preg_match(
        '#^/api/(horarios|bloqueos)/(\d+)(/estado)?$#',
        $uri,
        $agendaItemMatch
    )
) {

    AuthMiddleware::requireAdmin();

    $resourceAgenda = $agendaItemMatch[1];

    $agendaId = (int)$agendaItemMatch[2];

    $cambiarEstado = isset($agendaItemMatch[3])
        && $agendaItemMatch[3] === '/estado';

    $controller = $resourceAgenda === 'horarios'
        ? new HorarioProfesionalController()
        : new BloqueoProfesionalController();

    if ($method === 'PATCH') {

        if ($cambiarEstado) {

            $controller->estado($agendaId);
        }

        $controller->update($agendaId);
    }

    Response::json([
        'success' => false,
        'message' => 'Método no permitido.'
    ], 405);
}
// ==========================================
// CONTROLADORES Y RECURSOS
// ==========================================

$routes = [
    'categorias' => CategoriaController::class,
    'servicios' => ServicioController::class,
    'clientes' => ClienteController::class,
    'profesionales' => ProfesionalController::class,
    'reservas' => ReservaController::class,
    'pagos' => PagoController::class
];


// Validación del recurso solicitado.

if (
    !preg_match(
        '#^/api/([a-z]+)/?(?:/(\d+))?$#',
        $uri,
        $matches
    )
    || !isset($routes[$matches[1]])
) {

    Response::json([
        'success' => false,
        'message' => 'Endpoint no encontrado.'
    ], 404);
}


$resource = $matches[1];

$id = isset($matches[2])
    ? (int)$matches[2]
    : null;

$action = null;

$args = [];


// ==========================================
// MÉTODOS HTTP
// ==========================================

// GET: listar recursos.

if ($id === null && $method === 'GET') {
    $action = 'index';
}


// GET: consultar un recurso.

if ($id !== null && $method === 'GET') {
    $action = 'show';
    $args = [$id];
}


// POST: crear un recurso.

if ($id === null && $method === 'POST') {
    $action = 'store';
}


// PUT: actualización completa.

if ($id !== null && $method === 'PUT') {
    $action = 'update';
    $args = [$id, false];
}


// PATCH: actualización parcial.

if ($id !== null && $method === 'PATCH') {
    $action = 'update';
    $args = [$id, true];
}


// DELETE: eliminar un recurso.

if ($id !== null && $method === 'DELETE') {
    $action = 'destroy';
    $args = [$id];
}


// Validar que el método esté permitido.

if ($action === null) {

    Response::json([
        'success' => false,
        'message' => 'Método no permitido para este endpoint.'
    ], 405);
}

// Las reservas deben gestionarse mediante
// sus endpoints específicos.

if (
    $resource === 'reservas'
    && in_array(
        $method,
        ['PUT', 'PATCH', 'DELETE'],
        true
    )
) {

    AuthMiddleware::requireAdmin();

    Response::json([
        'success' => false,
        'message' => 'Utilizá los endpoints específicos para gestionar reservas.'
    ], 405);
}

// Proteger el estado laboral de las profesionales.

if (
    $resource === 'profesionales'
    && in_array(
        $method,
        ['PUT', 'PATCH', 'DELETE'],
        true
    )
) {

    AuthMiddleware::requireAdmin();

    if ($method === 'DELETE') {

        Response::json([
            'success' => false,
            'message' => 'Las profesionales deben desactivarse, no eliminarse.'
        ], 405);
    }

    $input = \App\Core\Request::body();

    if (array_key_exists('activo', $input)) {

        Response::json([
            'success' => false,
            'message' => 'Utilizá el endpoint específico para cambiar el estado.'
        ], 400);
    }
}
// ==========================================
// REGLAS DE ACCESO
// ==========================================

// Recursos que contienen información privada.

$privateResources = [
    'clientes',
    'profesionales',
    'reservas',
    'pagos'
];


// Solo el administrador puede consultar
// los recursos privados mediante el CRUD genérico.

if (
    $method === 'GET'
    && in_array($resource, $privateResources, true)
) {

    AuthMiddleware::requireAdmin();
} elseif ($method !== 'GET') {

    // Las modificaciones genéricas requieren
    // permisos administrativos.

    AuthMiddleware::requireAdmin();
}


// ==========================================
// EJECUCIÓN DEL CONTROLADOR
// ==========================================

$controller = new $routes[$resource]();

$controller->{$action}(...$args);
