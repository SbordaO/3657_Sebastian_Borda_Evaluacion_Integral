(() => {
  const API = window.YASNAILS_API;

  const TIMEZONE = "America/Argentina/Buenos_Aires";

  const $ = (selector) => document.querySelector(selector);

  let reservations = [];

  let selectedPeriod = "today";

  let selectedStatus = "all";

  // ==========================================
  // COMUNICACIÓN CON LA API
  // ==========================================

  async function request(path, options = {}) {
    const response = await fetch(`${API}${path}`, {
      ...options,

      credentials: "same-origin",

      headers: {
        Accept: "application/json",

        ...(options.body ? { "Content-Type": "application/json" } : {}),

        ...(options.headers || {}),
      },
    });

    const result = await response.json().catch(() => ({}));

    if (!response.ok || result.success === false) {
      const error = new Error(
        result.message || `Error HTTP ${response.status}`,
      );

      error.status = response.status;

      throw error;
    }

    return result;
  }

  // ==========================================
  // MENSAJES
  // ==========================================

  function showMessage(text, isError = false) {
    const message = $("#professional-message");

    message.textContent = text;

    message.style.color = isError ? "#a33d4d" : "#805061";
  }

  // ==========================================
  // FECHAS Y HORARIOS
  // ==========================================

  function parseDate(value) {
    return new Date(value.replace(" ", "T") + "-03:00");
  }

  function dateKey(date) {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: TIMEZONE,

      year: "numeric",

      month: "2-digit",

      day: "2-digit",
    }).formatToParts(date);

    const values = Object.fromEntries(
      parts.map((part) => [part.type, part.value]),
    );

    return `${values.year}-${values.month}-${values.day}`;
  }

  function formatDate(value) {
    return new Intl.DateTimeFormat("es-AR", {
      dateStyle: "long",

      timeZone: TIMEZONE,
    }).format(parseDate(value));
  }

  function formatTime(value) {
    return new Intl.DateTimeFormat("es-AR", {
      hour: "2-digit",

      minute: "2-digit",

      hourCycle: "h23",

      timeZone: TIMEZONE,
    }).format(parseDate(value));
  }

  function getWeekRange() {
    const today = dateKey(new Date());

    const date = new Date(`${today}T12:00:00Z`);

    const weekday = date.getUTCDay();

    const daysFromMonday = (weekday + 6) % 7;

    const monday = new Date(date);

    monday.setUTCDate(date.getUTCDate() - daysFromMonday);

    const sunday = new Date(monday);

    sunday.setUTCDate(monday.getUTCDate() + 6);

    return {
      start: monday.toISOString().slice(0, 10),
      end: sunday.toISOString().slice(0, 10),
    };
  }

  // ==========================================
  // CREACIÓN SEGURA DE ELEMENTOS
  // ==========================================

  function createElement(tag, className, text) {
    const element = document.createElement(tag);

    if (className) {
      element.className = className;
    }

    if (text !== undefined) {
      element.textContent = text;
    }

    return element;
  }

  // ==========================================
  // DATOS DE LA PROFESIONAL
  // ==========================================

  function renderUser(user) {
    const name = user.name || user.nombre || "Profesional";

    $("#professional-greeting").textContent = `Hola, ${name.split(" ")[0]}.`;

    $("#current-date").textContent = new Intl.DateTimeFormat("es-AR", {
      dateStyle: "full",

      timeZone: TIMEZONE,
    }).format(new Date());
  }

  // ==========================================
  // ESTADÍSTICAS
  // ==========================================

  function renderStats() {
    const today = dateKey(new Date());

    const todayReservations = reservations.filter(
      (item) =>
        dateKey(parseDate(item.inicio)) === today &&
        item.estado !== "cancelada",
    );

    const pending = reservations.filter((item) => item.estado === "pendiente");

    const confirmed = reservations.filter(
      (item) => item.estado === "confirmada",
    );

    const completed = reservations.filter(
      (item) => item.estado === "completada",
    );

    $("#stat-today").textContent = todayReservations.length;

    $("#stat-pending").textContent = pending.length;

    $("#stat-confirmed").textContent = confirmed.length;

    $("#stat-completed").textContent = completed.length;
  }

  // ==========================================
  // FILTRAR RESERVAS
  // ==========================================

  function filterReservations() {
    const today = dateKey(new Date());

    const week = getWeekRange();

    return reservations
      .filter((item) => {
        const date = dateKey(parseDate(item.inicio));

        let matchesPeriod = true;

        if (selectedPeriod === "today") {
          matchesPeriod = date === today;
        } else if (selectedPeriod === "week") {
          matchesPeriod = date >= week.start && date <= week.end;
        }

        const matchesStatus =
          selectedStatus === "all" || item.estado === selectedStatus;

        return matchesPeriod && matchesStatus;
      })
      .sort((a, b) => parseDate(a.inicio) - parseDate(b.inicio));
  }

  // ==========================================
  // MOSTRAR AGENDA
  // ==========================================
  function canConfirm(item) {
    return item.estado === "pendiente";
  }

  function canComplete(item) {
    return item.estado === "confirmada" && parseDate(item.fin) <= new Date();
  }

  async function confirmAppointment(reservationId, button, appointmentEnded) {
    const confirmationMessage = appointmentEnded
      ? "El horario de este turno ya finalizó. ¿Confirmás que fue atendido?"
      : "¿Confirmás este turno?";

    const confirmed = window.confirm(confirmationMessage);

    if (!confirmed) {
      return;
    }

    button.disabled = true;

    button.textContent = "Confirmando...";

    showMessage("");

    try {
      const result = await request("/reservas/confirmar-profesional", {
        method: "POST",

        body: JSON.stringify({
          id_reserva: reservationId,
        }),
      });

      showMessage(result.message);

      try {
        await loadAgenda();
      } catch (error) {
        showMessage(
          "El turno fue confirmado. Actualizá la agenda para visualizar el cambio.",
        );
      }
    } catch (error) {
      if (error.status === 401 || error.status === 403) {
        location.replace("../cuenta.html");

        return;
      }

      showMessage(error.message, true);

      button.disabled = false;

      button.textContent = "Confirmar turno";
    }
  }

  async function completeAppointment(reservationId, button) {
    const confirmed = window.confirm(
      "¿Confirmás que el servicio fue realizado?",
    );

    if (!confirmed) {
      return;
    }

    button.disabled = true;

    button.textContent = "Procesando...";

    showMessage("");

    try {
      const result = await request("/reservas/completar", {
        method: "POST",

        body: JSON.stringify({
          id_reserva: reservationId,
        }),
      });

      showMessage(result.message);

      try {
        await loadAgenda();
      } catch (error) {
        showMessage(
          "El servicio fue completado. Actualizá la agenda para visualizar el cambio.",
        );
      }
    } catch (error) {
      showMessage(error.message, true);

      button.disabled = false;

      button.textContent = "Completar servicio";
    }
  }
  function renderAppointmentTimes(item) {
    const section = createElement("div", "appointment-timing");

    // Una reserva cancelada no ocupa la agenda.
    if (item.estado === "cancelada") {
      section.appendChild(
        createElement(
          "p",
          "timing-released",
          "Horario liberado por cancelación.",
        ),
      );

      return section;
    }

    const start = parseDate(item.inicio);
    const end = parseDate(item.fin);

    const duration = Math.round((end.getTime() - start.getTime()) / 60000);

    const preparation = Number(item.tiempo_preparacion_minutos ?? 0);

    const total = duration + preparation;

    if (
      !Number.isFinite(duration) ||
      duration <= 0 ||
      !Number.isInteger(preparation) ||
      preparation < 0 ||
      preparation > 120
    ) {
      section.textContent = "Tiempos no disponibles.";

      return section;
    }

    const occupationEnd = new Date(end.getTime() + preparation * 60000);

    const endTime = new Intl.DateTimeFormat("es-AR", {
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
      timeZone: TIMEZONE,
    }).format(occupationEnd);

    // Detalle de tiempos.

    const details = createElement("div", "timing-details");

    details.append(
      createElement("span", "timing-attention", `Atención: ${duration} min`),

      createElement(
        "span",
        "timing-preparation",
        `Preparación: ${preparation} min`,
      ),

      createElement("span", "timing-total", `Total: ${total} min`),
    );

    // Barra proporcional de ocupación.

    const timeline = createElement("div", "timing-bar");

    timeline.setAttribute("aria-hidden", "true");

    const attentionBar = createElement("div", "timing-bar-attention");

    attentionBar.style.width = `${(duration / total) * 100}%`;

    timeline.appendChild(attentionBar);

    if (preparation > 0) {
      const preparationBar = createElement("div", "timing-bar-preparation");

      preparationBar.style.width = `${(preparation / total) * 100}%`;

      timeline.appendChild(preparationBar);
    }

    // Finalización de la ocupación.

    const occupation = createElement(
      "p",
      "timing-occupation",
      `Fin de ocupación: ${endTime}`,
    );

    section.append(details, timeline, occupation);

    return section;
  }

  function renderAgenda() {
    const container = $("#agenda-list");

    container.replaceChildren();

    const filtered = filterReservations();

    if (!filtered.length) {
      container.appendChild(
        createElement(
          "p",
          "empty-agenda",
          "No tenés turnos para el período seleccionado.",
        ),
      );

      return;
    }

    const validStates = ["pendiente", "confirmada", "completada", "cancelada"];

    filtered.forEach((item) => {
      const card = createElement("article", "appointment");

      // Horario.

      const time = createElement("div", "appointment-time");

      time.append(
        createElement("strong", "", formatTime(item.inicio)),

        createElement("span", "", `Atención hasta ${formatTime(item.fin)}`),
      );

      // Información del cliente.

      const info = createElement("div", "appointment-info");

      const clientName = [item.cliente_nombres, item.cliente_apellidos]
        .filter(Boolean)
        .join(" ");

      info.append(
        createElement("h3", "", clientName || "Cliente"),

        createElement("p", "", `Servicio: ${item.servicio}`),

        createElement("p", "", `Fecha: ${formatDate(item.inicio)}`),

        createElement(
          "p",
          "",
          `Teléfono: ${item.cliente_telefono || "No registrado"}`,
        ),

        createElement("p", "", `Reserva N.º ${item.id_reserva}`),
      );

      if (item.observaciones) {
        info.appendChild(
          createElement("p", "", `Observaciones: ${item.observaciones}`),
        );
      }

      // Estado de la reserva.

      const state = validStates.includes(item.estado)
        ? item.estado
        : "desconocido";

      const status = createElement(
        "span",
        `appointment-status status-${state}`,
        state,
      );

      const actions = createElement("div", "appointment-actions");

      actions.appendChild(status);

      // confirmar turno.

      if (canConfirm(item)) {
        const confirmButton = createElement(
          "button",
          "confirm-button",
          "Confirmar turno",
        );

        confirmButton.type = "button";

        confirmButton.addEventListener("click", () => {
          confirmAppointment(
            item.id_reserva,
            confirmButton,
            parseDate(item.fin) <= new Date(),
          );
        });

        actions.appendChild(confirmButton);
      }

      if (canComplete(item)) {
        const completeButton = createElement(
          "button",
          "complete-button",
          "Completar servicio",
        );

        completeButton.type = "button";

        completeButton.addEventListener("click", () => {
          completeAppointment(item.id_reserva, completeButton);
        });

        actions.appendChild(completeButton);
      }

      const timing = renderAppointmentTimes(item);

      card.append(time, info, actions, timing);

      container.appendChild(card);
    });
  }

  // ==========================================
  // CARGAR AGENDA DESDE MYSQL
  // ==========================================

  async function loadAgenda() {
    const result = await request("/reservas/mi-agenda");

    if (!Array.isArray(result.data)) {
      throw new Error("La API devolvió una agenda no válida.");
    }

    reservations = result.data;

    renderStats();

    renderAgenda();
  }

  // ==========================================
  // FILTROS DE PERÍODO
  // ==========================================

  document
    .querySelectorAll("[data-period]")

    .forEach((button) => {
      button.addEventListener("click", () => {
        selectedPeriod = button.dataset.period;

        document
          .querySelectorAll("[data-period]")

          .forEach((item) => {
            item.classList.toggle("is-active", item === button);
          });

        renderAgenda();
      });
    });

  // ==========================================
  // FILTRO POR ESTADO
  // ==========================================

  $("#status-filter").addEventListener("change", (event) => {
    selectedStatus = event.target.value;

    renderAgenda();
  });

  // ==========================================
  // ACTUALIZAR AGENDA
  // ==========================================

  $("#refresh-agenda").addEventListener("click", async () => {
    const button = $("#refresh-agenda");

    button.disabled = true;

    button.textContent = "Actualizando...";

    showMessage("");

    try {
      await loadAgenda();

      showMessage("Agenda actualizada correctamente.");
    } catch (error) {
      if (error.status === 401 || error.status === 403) {
        location.replace("../cuenta.html");

        return;
      }

      showMessage(error.message, true);
    } finally {
      button.disabled = false;

      button.textContent = "Actualizar agenda";
    }
  });

  // ==========================================
  // CERRAR SESIÓN
  // ==========================================

  $("#professional-logout").addEventListener("click", async () => {
    const button = $("#professional-logout");

    button.disabled = true;

    try {
      await request("/auth/logout", {
        method: "POST",

        body: "{}",
      });

      location.replace("../index.html");
    } catch (error) {
      showMessage(error.message, true);
    } finally {
      button.disabled = false;
    }
  });

  // ==========================================
  // VERIFICAR SESIÓN Y ROL
  // ==========================================

  async function initialize() {
    try {
      const result = await request("/auth/me");

      const user = result.user;

      if (!user) {
        location.replace("../cuenta.html");

        return;
      }

      if (user.role === "admin") {
        location.replace("../admin/dashboard.html");

        return;
      }

      if (user.role === "cliente") {
        location.replace("../perfil.html");

        return;
      }

      if (user.role !== "profesional") {
        location.replace("../cuenta.html");

        return;
      }

      renderUser(user);

      $("#professional-content").hidden = false;

      showMessage("");

      await loadAgenda();
    } catch (error) {
      if (error.status === 401 || error.status === 403) {
        location.replace("../cuenta.html");

        return;
      }

      showMessage(error.message, true);

      $("#agenda-list").textContent = "No se pudo cargar la agenda.";
    }
  }

  initialize();
})();
