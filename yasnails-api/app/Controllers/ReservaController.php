<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Core\Database;
use App\Core\Request;
use App\Core\Response;
use App\Core\ReservaTiempo;
use App\Middleware\AuthMiddleware;
use App\Models\Reserva;
use DateTimeImmutable;
use DateTimeZone;
use PDO;
use Throwable;

final class ReservaController extends BaseController
{
    private DateTimeZone $timezone;

    public function __construct()
    {
        $this->model = new Reserva();

        // Yas Nails opera en Argentina, aunque el administrador
        // acceda desde otro país.
        $this->timezone = new DateTimeZone(
            'America/Argentina/Buenos_Aires'
        );
    }


    /**
     * GET /api/reservas/disponibilidad
     *
     * Parámetros:
     * fecha=2026-12-15
     * id_servicio=1
     *
     * Devuelve profesionales habilitadas y horarios libres.
     */

    public function disponibilidad(): never
    {
        $fecha = trim((string)($_GET['fecha'] ?? ''));

        $idServicio = filter_var(
            $_GET['id_servicio'] ?? null,
            FILTER_VALIDATE_INT
        );

        if (
            !$idServicio
            || $idServicio < 1
            || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $fecha)
        ) {
            Response::json([
                'success' => false,
                'message' => 'Fecha o servicio inválido.'
            ], 400);
        }

        $date = DateTimeImmutable::createFromFormat(
            '!Y-m-d',
            $fecha,
            $this->timezone
        );

        $dateErrors = DateTimeImmutable::getLastErrors();

        if (
            !$date
            || (
                $dateErrors !== false
                && (
                    $dateErrors['warning_count'] > 0
                    || $dateErrors['error_count'] > 0
                )
            )
            || $date->format('Y-m-d') !== $fecha
        ) {
            Response::json([
                'success' => false,
                'message' => 'La fecha no es válida.'
            ], 400);
        }

        $now = new DateTimeImmutable(
            'now',
            $this->timezone
        );

        if ($date->format('Y-m-d') < $now->format('Y-m-d')) {
            Response::json([
                'success' => false,
                'message' => 'No se pueden consultar fechas pasadas.'
            ], 400);
        }

        $pdo = Database::connection();

        // Obtener la configuración vigente del servicio.
        $serviceQuery = $pdo->prepare(
            'SELECT
            id_servicios,
            nombre,
            precio,
            duracion_minutos,
            tiempo_preparacion_minutos
         FROM servicios
         WHERE id_servicios = ?
           AND activo = 1
         LIMIT 1'
        );

        $serviceQuery->execute([$idServicio]);

        $service = $serviceQuery->fetch(PDO::FETCH_ASSOC);

        if (!$service) {
            Response::json([
                'success' => false,
                'message' => 'El servicio no existe o no está disponible.'
            ], 404);
        }

        $duration = (int)$service['duracion_minutos'];

        $preparation = (int)$service['tiempo_preparacion_minutos'];

        if (
            $duration < 1
            || $service['precio'] === null
            || $preparation < 0
            || $preparation > ReservaTiempo::MAX_PREPARACION
        ) {
            Response::json([
                'success' => false,
                'message' => 'El servicio no tiene una configuración válida.'
            ], 409);
        }

        $dayStart = $date->setTime(0, 0, 0);

        $dayEnd = $dayStart->modify('+1 day');

        $diaSemana = (int)$date->format('N');

        // Profesionales habilitadas para el servicio.
        $professionalQuery = $pdo->prepare(
            'SELECT
            p.id_profesional,
            p.nombres,
            p.apellidos,
            p.especialidad
         FROM profesionales p
         INNER JOIN servicios_profesionales sp
            ON sp.id_profesional = p.id_profesional
         WHERE p.activo = 1
           AND sp.activo = 1
           AND sp.id_servicios = ?
         ORDER BY p.nombres, p.apellidos'
        );

        $professionalQuery->execute([$idServicio]);

        $professionals = $professionalQuery->fetchAll(
            PDO::FETCH_ASSOC
        );

        $result = [];

        foreach ($professionals as $professional) {

            $professionalId = (int)$professional['id_profesional'];

            // Horarios laborales activos.
            $scheduleQuery = $pdo->prepare(
                'SELECT hora_inicio, hora_fin
             FROM horarios_profesionales
             WHERE id_profesional = ?
               AND dia_semana = ?
               AND activo = 1
             ORDER BY hora_inicio'
            );

            $scheduleQuery->execute([
                $professionalId,
                $diaSemana
            ]);

            $schedules = $scheduleQuery->fetchAll(
                PDO::FETCH_ASSOC
            );

            // Reservas con su margen histórico de preparación.
            $reservationQuery = $pdo->prepare(
                "SELECT
                inicio,
                fin,
                tiempo_preparacion_minutos,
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
               AND inicio < ?
               AND DATE_ADD(
                   fin,
                   INTERVAL tiempo_preparacion_minutos MINUTE
               ) > ?"
            );

            $reservationQuery->execute([
                $professionalId,
                $dayEnd->format('Y-m-d H:i:s'),
                $dayStart->format('Y-m-d H:i:s')
            ]);

            $reservations = $reservationQuery->fetchAll(
                PDO::FETCH_ASSOC
            );

            // Bloqueos puntuales.
            $blockQuery = $pdo->prepare(
                'SELECT inicio, fin
             FROM bloqueos_profesionales
             WHERE id_profesional = ?
               AND activo = 1
               AND inicio < ?
               AND fin > ?'
            );

            $blockQuery->execute([
                $professionalId,
                $dayEnd->format('Y-m-d H:i:s'),
                $dayStart->format('Y-m-d H:i:s')
            ]);

            $blocks = $blockQuery->fetchAll(
                PDO::FETCH_ASSOC
            );

            $slots = [];

            foreach ($schedules as $schedule) {

                $shiftStart = new DateTimeImmutable(
                    $fecha . ' ' . $schedule['hora_inicio'],
                    $this->timezone
                );

                $shiftEnd = new DateTimeImmutable(
                    $fecha . ' ' . $schedule['hora_fin'],
                    $this->timezone
                );

                $cursor = $shiftStart;

                while (true) {

                    $times = ReservaTiempo::calcular(
                        $cursor,
                        $duration,
                        $preparation
                    );

                    $slotEnd = $times['fin'];

                    $occupationEnd = $times['fin_ocupacion'];

                    // Toda la ocupación debe estar dentro
                    // de la jornada laboral.
                    if ($occupationEnd > $shiftEnd) {
                        break;
                    }

                    if ($cursor <= $now) {

                        $cursor = $cursor->modify(
                            '+' . ReservaTiempo::INTERVALO_TURNOS
                                . ' minutes'
                        );

                        continue;
                    }

                    $occupied = false;

                    // Comprobar atención y preparación
                    // de las reservas existentes.
                    foreach ($reservations as $reservation) {

                        if (ReservaTiempo::seSuperponen(
                            $cursor,
                            $occupationEnd,
                            new DateTimeImmutable(
                                $reservation['inicio'],
                                $this->timezone
                            ),
                            new DateTimeImmutable(
                                $reservation['fin_ocupacion'],
                                $this->timezone
                            )
                        )) {
                            $occupied = true;
                            break;
                        }
                    }

                    // Comprobar bloqueos.
                    if (!$occupied) {

                        foreach ($blocks as $block) {

                            if (ReservaTiempo::seSuperponen(
                                $cursor,
                                $occupationEnd,
                                new DateTimeImmutable(
                                    $block['inicio'],
                                    $this->timezone
                                ),
                                new DateTimeImmutable(
                                    $block['fin'],
                                    $this->timezone
                                )
                            )) {
                                $occupied = true;
                                break;
                            }
                        }
                    }

                    if (!$occupied) {

                        $slots[] = [
                            'inicio' => $cursor->format('H:i'),
                            'fin' => $slotEnd->format('H:i'),
                            'fin_ocupacion' =>
                            $occupationEnd->format('H:i'),
                            'tiempo_preparacion_minutos' =>
                            $preparation,
                            'ocupacion_total_minutos' =>
                            $duration + $preparation
                        ];
                    }

                    $cursor = $cursor->modify(
                        '+' . ReservaTiempo::INTERVALO_TURNOS
                            . ' minutes'
                    );
                }
            }

            // Eliminar posibles horarios duplicados.
            $uniqueSlots = [];

            foreach ($slots as $slot) {
                $uniqueSlots[$slot['inicio']] = $slot;
            }

            $result[] = [
                'id_profesional' => $professionalId,
                'nombre' => trim(
                    $professional['nombres'] . ' '
                        . $professional['apellidos']
                ),
                'especialidad' => $professional['especialidad'],
                'slots' => array_values($uniqueSlots)
            ];
        }

        Response::json([
            'success' => true,
            'data' => [
                'fecha' => $fecha,
                'servicio' => [
                    'id' => (int)$service['id_servicios'],
                    'nombre' => $service['nombre'],
                    'precio' => $service['precio'],
                    'duracion_minutos' => $duration,
                    'tiempo_preparacion_minutos' => $preparation,
                    'ocupacion_total_minutos' =>
                    $duration + $preparation
                ],
                'profesionales' => $result
            ]
        ]);
    }



    /**
     * POST /api/reservas
     *
     * Solo clientes autenticados pueden reservar.
     * El id_cliente se obtiene de la sesión, nunca del formulario.
     */

    public function store(): never
    {
        $user = AuthMiddleware::requireRole('cliente');

        $clientId = (int)($user['id_cliente'] ?? 0);

        if ($clientId < 1) {
            Response::json([
                'success' => false,
                'message' => 'La cuenta no tiene un perfil de cliente vinculado.'
            ], 403);
        }

        $input = Request::body();

        $serviceId = filter_var(
            $input['id_servicio'] ?? null,
            FILTER_VALIDATE_INT
        );

        $professionalId = filter_var(
            $input['id_profesional'] ?? null,
            FILTER_VALIDATE_INT
        );

        $startRaw = is_string($input['inicio'] ?? null)
            ? trim($input['inicio'])
            : '';

        $observations = $input['observaciones'] ?? '';

        if (
            !$serviceId
            || $serviceId < 1
            || !$professionalId
            || $professionalId < 1
            || !is_string($observations)
            || strlen($observations) > 1000
            || !preg_match(
                '/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:00$/',
                $startRaw
            )
        ) {
            Response::json([
                'success' => false,
                'message' => 'Los datos de la reserva no son válidos.'
            ], 400);
        }

        $start = DateTimeImmutable::createFromFormat(
            '!Y-m-d H:i:s',
            $startRaw,
            $this->timezone
        );

        $dateErrors = DateTimeImmutable::getLastErrors();

        if (
            !$start
            || (
                $dateErrors !== false
                && (
                    $dateErrors['warning_count'] > 0
                    || $dateErrors['error_count'] > 0
                )
            )
            || $start->format('Y-m-d H:i:s') !== $startRaw
        ) {
            Response::json([
                'success' => false,
                'message' => 'La fecha y hora seleccionadas no son válidas.'
            ], 400);
        }

        if (
            $start <= new DateTimeImmutable(
                'now',
                $this->timezone
            )
        ) {
            Response::json([
                'success' => false,
                'message' => 'El horario seleccionado ya pasó.'
            ], 409);
        }

        $pdo = Database::connection();

        try {

            $pdo->beginTransaction();

            // Serializar operaciones de la misma profesional.
            $professionalQuery = $pdo->prepare(
                'SELECT id_profesional
             FROM profesionales
             WHERE id_profesional = ?
               AND activo = 1
             LIMIT 1
             FOR UPDATE'
            );

            $professionalQuery->execute([
                $professionalId
            ]);

            if (!$professionalQuery->fetch()) {
                $this->reject(
                    $pdo,
                    'La profesional no está disponible.',
                    404
                );
            }

            // Revalidar la fecha después de adquirir el bloqueo.
            if (
                $start <= new DateTimeImmutable(
                    'now',
                    $this->timezone
                )
            ) {
                $this->reject(
                    $pdo,
                    'El horario seleccionado ya pasó.',
                    409
                );
            }

            // Obtener precio, duración y preparación
            // directamente desde la base de datos.
            $serviceQuery = $pdo->prepare(
                'SELECT
                s.id_servicios,
                s.nombre,
                s.precio,
                s.duracion_minutos,
                s.tiempo_preparacion_minutos
             FROM servicios s
             INNER JOIN servicios_profesionales sp
                ON sp.id_servicios = s.id_servicios
             WHERE s.id_servicios = ?
               AND sp.id_profesional = ?
               AND s.activo = 1
               AND sp.activo = 1
             LIMIT 1
             FOR UPDATE'
            );

            $serviceQuery->execute([
                $serviceId,
                $professionalId
            ]);

            $service = $serviceQuery->fetch(
                PDO::FETCH_ASSOC
            );

            if (!$service) {
                $this->reject(
                    $pdo,
                    'La profesional no realiza ese servicio o no está disponible.',
                    409
                );
            }

            $duration = (int)$service['duracion_minutos'];

            $preparation = (int)$service['tiempo_preparacion_minutos'];

            if (
                $service['precio'] === null
                || $duration < 1
                || $preparation < 0
                || $preparation > ReservaTiempo::MAX_PREPARACION
            ) {
                $this->reject(
                    $pdo,
                    'El servicio no tiene una configuración válida.',
                    409
                );
            }

            // Calcular los tiempos definitivos.
            $times = ReservaTiempo::calcular(
                $start,
                $duration,
                $preparation
            );

            $end = $times['fin'];

            $occupationEnd = $times['fin_ocupacion'];

            $weekday = (int)$start->format('N');

            // Validar la jornada laboral completa.
            $scheduleQuery = $pdo->prepare(
                'SELECT hora_inicio, hora_fin
             FROM horarios_profesionales
             WHERE id_profesional = ?
               AND dia_semana = ?
               AND activo = 1
             ORDER BY hora_inicio
             FOR UPDATE'
            );

            $scheduleQuery->execute([
                $professionalId,
                $weekday
            ]);

            $schedules = $scheduleQuery->fetchAll(
                PDO::FETCH_ASSOC
            );

            $insideSchedule = false;

            foreach ($schedules as $schedule) {

                $shiftStart = new DateTimeImmutable(
                    $start->format('Y-m-d') . ' '
                        . $schedule['hora_inicio'],
                    $this->timezone
                );

                $shiftEnd = new DateTimeImmutable(
                    $start->format('Y-m-d') . ' '
                        . $schedule['hora_fin'],
                    $this->timezone
                );

                $secondsFromStart =
                    $start->getTimestamp()
                    - $shiftStart->getTimestamp();

                $intervalSeconds =
                    ReservaTiempo::INTERVALO_TURNOS * 60;

                if (
                    $start >= $shiftStart
                    && $occupationEnd <= $shiftEnd
                    && $secondsFromStart >= 0
                    && $secondsFromStart % $intervalSeconds === 0
                ) {
                    $insideSchedule = true;
                    break;
                }
            }

            if (!$insideSchedule) {
                $this->reject(
                    $pdo,
                    'El servicio y su preparación deben estar dentro de la jornada laboral.',
                    409
                );
            }

            // Comprobar bloqueos durante toda la ocupación.
            $blockQuery = $pdo->prepare(
                'SELECT id_bloqueo
             FROM bloqueos_profesionales
             WHERE id_profesional = ?
               AND activo = 1
               AND inicio < ?
               AND fin > ?
             LIMIT 1
             FOR UPDATE'
            );

            $blockQuery->execute([
                $professionalId,
                $occupationEnd->format('Y-m-d H:i:s'),
                $start->format('Y-m-d H:i:s')
            ]);

            if ($blockQuery->fetch()) {
                $this->reject(
                    $pdo,
                    'El horario de atención o preparación está bloqueado.',
                    409
                );
            }

            // Comprobar conflictos con otras reservas.
            // Se utiliza el margen histórico de cada reserva.
            $conflictQuery = $pdo->prepare(
                "SELECT id_reserva
             FROM reservas
             WHERE id_profesional = ?
               AND estado IN (
                   'pendiente',
                   'confirmada',
                   'completada'
               )
               AND inicio < ?
               AND DATE_ADD(
                   fin,
                   INTERVAL tiempo_preparacion_minutos MINUTE
               ) > ?
             LIMIT 1
             FOR UPDATE"
            );

            $conflictQuery->execute([
                $professionalId,
                $occupationEnd->format('Y-m-d H:i:s'),
                $start->format('Y-m-d H:i:s')
            ]);

            if ($conflictQuery->fetch()) {
                $this->reject(
                    $pdo,
                    'Ese horario coincide con otra reserva o su tiempo de preparación.',
                    409
                );
            }

            // Guardar el margen vigente como dato histórico.
            $insert = $pdo->prepare(
                "INSERT INTO reservas (
                id_cliente,
                id_profesional,
                id_servicio,
                inicio,
                fin,
                tiempo_preparacion_minutos,
                precio_acordado,
                estado,
                observaciones
            ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pendiente', ?)"
            );

            $insert->execute([
                $clientId,
                $professionalId,
                $serviceId,
                $start->format('Y-m-d H:i:s'),
                $end->format('Y-m-d H:i:s'),
                $preparation,
                $service['precio'],
                trim($observations) !== ''
                    ? trim($observations)
                    : null
            ]);

            $reservationId = (int)$pdo->lastInsertId();

            $pdo->commit();

            Response::json([
                'success' => true,
                'message' => 'La solicitud de turno fue registrada.',
                'data' => [
                    'id_reserva' => $reservationId,
                    'servicio' => $service['nombre'],
                    'inicio' => $start->format('Y-m-d H:i:s'),
                    'fin' => $end->format('Y-m-d H:i:s'),
                    'fin_ocupacion' =>
                    $occupationEnd->format('Y-m-d H:i:s'),
                    'duracion_minutos' => $duration,
                    'tiempo_preparacion_minutos' => $preparation,
                    'ocupacion_total_minutos' =>
                    $duration + $preparation,
                    'precio_acordado' => $service['precio'],
                    'estado' => 'pendiente'
                ]
            ], 201);
        } catch (Throwable $e) {

            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }

            throw $e;
        }
    }



    /**
     * GET /api/reservas/mis-reservas
     *
     * Reservas del cliente autenticado.
     */
    public function misReservas(): never
    {
        $user = AuthMiddleware::requireRole('cliente');

        $query = Database::connection()->prepare(
            'SELECT
                r.id_reserva,
                r.inicio,
                r.fin,
                r.tiempo_preparacion_minutos,
                DATE_ADD(
                    r.fin,
                    INTERVAL r.tiempo_preparacion_minutos MINUTE
                ) AS fin_ocupacion, 
                r.precio_acordado,
                r.estado,
                r.observaciones,
                s.nombre AS servicio,
                p.nombres AS profesional_nombres,
                p.apellidos AS profesional_apellidos
             FROM reservas r
             INNER JOIN servicios s
                ON s.id_servicios = r.id_servicio
             INNER JOIN profesionales p
                ON p.id_profesional = r.id_profesional
             WHERE r.id_cliente = ?
             ORDER BY r.inicio DESC'
        );

        $query->execute([
            (int)$user['id_cliente']
        ]);

        Response::json([
            'success' => true,
            'data' => $query->fetchAll(PDO::FETCH_ASSOC)
        ]);
    }
    /**
     * POST /api/reservas/cancelar
     *
     * Permite cancelar una reserva propia.
     */
    public function cancelar(): never
    {
        $user = AuthMiddleware::requireRole('cliente');

        $clientId = (int)($user['id_cliente'] ?? 0);

        if ($clientId < 1) {

            Response::json([
                'success' => false,
                'message' => 'La cuenta no tiene un cliente vinculado.'
            ], 403);
        }

        $input = Request::body();

        $reservationId = filter_var(
            $input['id_reserva'] ?? null,
            FILTER_VALIDATE_INT
        );

        if (!$reservationId || $reservationId < 1) {

            Response::json([
                'success' => false,
                'message' => 'El identificador de la reserva no es válido.'
            ], 400);
        }

        $now = new DateTimeImmutable(
            'now',
            $this->timezone
        );

        $limit = $now->modify('+24 hours');

        $cancelled = $this->model->cancelarPorCliente(
            $reservationId,
            $clientId,
            $now->format('Y-m-d H:i:s'),
            $limit->format('Y-m-d H:i:s')
        );

        if (!$cancelled) {

            Response::json([
                'success' => false,
                'message' => 'La reserva no existe o no puede ser cancelada.'
            ], 409);
        }

        Response::json([
            'success' => true,
            'message' => 'Tu reserva fue cancelada correctamente.',
            'data' => [
                'id_reserva' => $reservationId,
                'estado' => 'cancelada'
            ]
        ]);
    }

    /**
     * GET /api/reservas/mi-agenda
     *
     * Agenda de la profesional autenticada.
     */
    public function miAgenda(): never
    {
        $user = AuthMiddleware::requireRole('profesional');

        $query = Database::connection()->prepare(
            'SELECT
                r.id_reserva,
                r.inicio,
                r.fin,
                r.tiempo_preparacion_minutos,
                DATE_ADD(
                    r.fin,
                    INTERVAL r.tiempo_preparacion_minutos MINUTE
                ) AS fin_ocupacion,
                r.precio_acordado,
                r.estado,
                r.observaciones,
                s.nombre AS servicio,
                c.nombres AS cliente_nombres,
                c.apellidos AS cliente_apellidos,
                c.telefono AS cliente_telefono
             FROM reservas r
             INNER JOIN servicios s
                ON s.id_servicios = r.id_servicio
             INNER JOIN clientes c
                ON c.id_cliente = r.id_cliente
             WHERE r.id_profesional = ?
             ORDER BY r.inicio ASC'
        );

        $query->execute([
            (int)$user['id_profesional']
        ]);

        Response::json([
            'success' => true,
            'data' => $query->fetchAll(PDO::FETCH_ASSOC)
        ]);
    }



    /**
     * POST /api/reservas/confirmar
     */
    public function confirmar(): never
    {
        AuthMiddleware::requireAdmin();

        $reservationId = $this->getReservationId();

        $updated = $this->model->confirmarReserva(
            $reservationId
        );

        if (!$updated) {

            Response::json([
                'success' => false,
                'message' => 'La reserva no existe o no puede ser confirmada.'
            ], 409);
        }

        Response::json([
            'success' => true,
            'message' => 'Reserva confirmada correctamente.',
            'data' => [
                'id_reserva' => $reservationId,
                'estado' => 'confirmada'
            ]
        ]);
    }

    /**
     * POST /api/reservas/confirmar-profesional
     */
    public function confirmarProfesional(): never
    {
        $user = AuthMiddleware::requireRole(
            'profesional'
        );

        $professionalId = (int)(
            $user['id_profesional'] ?? 0
        );

        if ($professionalId < 1) {

            Response::json([
                'success' => false,
                'message' => 'La cuenta no tiene una profesional vinculada.'
            ], 403);
        }

        $reservationId = $this->getReservationId();

        $updated = $this->model->confirmarReserva(
            $reservationId,
            $professionalId
        );

        if (!$updated) {

            Response::json([
                'success' => false,
                'message' => 'La reserva no existe o no puede ser confirmada.'
            ], 409);
        }

        Response::json([
            'success' => true,
            'message' => 'Turno confirmado correctamente.',
            'data' => [
                'id_reserva' => $reservationId,
                'estado' => 'confirmada'
            ]
        ]);
    }

    /**
     * POST /api/reservas/completar
     */
    public function completar(): never
    {
        $user = AuthMiddleware::requireRole(
            'profesional'
        );

        $professionalId = (int)(
            $user['id_profesional'] ?? 0
        );

        if ($professionalId < 1) {

            Response::json([
                'success' => false,
                'message' => 'La cuenta no tiene una profesional vinculada.'
            ], 403);
        }

        $reservationId = $this->getReservationId();

        $now = new DateTimeImmutable(
            'now',
            $this->timezone
        );

        $updated = $this->model->completarReserva(
            $reservationId,
            $now->format('Y-m-d H:i:s'),
            $professionalId
        );

        if (!$updated) {

            Response::json([
                'success' => false,
                'message' => 'La reserva no existe o no puede ser completada.'
            ], 409);
        }

        Response::json([
            'success' => true,
            'message' => 'Servicio completado correctamente.',
            'data' => [
                'id_reserva' => $reservationId,
                'estado' => 'completada'
            ]
        ]);
    }

    /**
     * POST /api/reservas/gestionar
     */
    public function gestionar(): never
    {
        AuthMiddleware::requireAdmin();

        $reservationId = $this->getReservationId();

        $input = Request::body();

        $estado = $input['estado'] ?? '';

        if (!in_array(
            $estado,
            ['completada', 'cancelada'],
            true
        )) {

            Response::json([
                'success' => false,
                'message' => 'El estado solicitado no es válido.'
            ], 400);
        }

        $now = new DateTimeImmutable(
            'now',
            $this->timezone
        );

        if ($estado === 'completada') {

            $updated = $this->model->completarReserva(
                $reservationId,
                $now->format('Y-m-d H:i:s')
            );
        } else {

            $updated = $this->model->cancelarPorAdmin(
                $reservationId
            );
        }

        if (!$updated) {

            Response::json([
                'success' => false,
                'message' => 'No se permite realizar ese cambio de estado.'
            ], 409);
        }

        Response::json([
            'success' => true,
            'message' => 'Estado actualizado correctamente.',
            'data' => [
                'id_reserva' => $reservationId,
                'estado' => $estado
            ]
        ]);
    }

    private function getReservationId(): int
    {
        $input = Request::body();

        $reservationId = filter_var(
            $input['id_reserva'] ?? null,
            FILTER_VALIDATE_INT
        );

        if (!$reservationId || $reservationId < 1) {

            Response::json([
                'success' => false,
                'message' => 'El identificador de la reserva no es válido.'
            ], 400);
        }

        return (int)$reservationId;
    }
    /**
     * Comprueba si dos intervalos se superponen.
     */
    private function overlaps(
        DateTimeImmutable $start,
        DateTimeImmutable $end,
        string $otherStart,
        string $otherEnd
    ): bool {

        $existingStart = new DateTimeImmutable(
            $otherStart,
            $this->timezone
        );

        $existingEnd = new DateTimeImmutable(
            $otherEnd,
            $this->timezone
        );

        return $start < $existingEnd
            && $end > $existingStart;
    }


    /**
     * Responde un error y revierte la transacción.
     */
    private function reject(
        PDO $pdo,
        string $message,
        int $status
    ): never {

        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }

        Response::json([
            'success' => false,
            'message' => $message
        ], $status);
    }
}
