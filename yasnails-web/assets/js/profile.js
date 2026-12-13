(() => {
  const API = window.YASNAILS_API;

  const $ = (selector) => document.querySelector(selector);

  // COMUNICACIÓN CON LA API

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

  // FORMATO DE FECHAS

  function parseDate(value) {
    return new Date(value.replace(" ", "T") + "-03:00");
  }

  function formatDate(value) {
    return new Intl.DateTimeFormat("es-AR", {
      dateStyle: "long",

      timeZone: "America/Argentina/Buenos_Aires",
    }).format(parseDate(value));
  }

  function formatTime(value) {
    return new Intl.DateTimeFormat("es-AR", {
      hour: "2-digit",

      minute: "2-digit",

      timeZone: "America/Argentina/Buenos_Aires",
    }).format(parseDate(value));
  }

  function formatPrice(value) {
    return new Intl.NumberFormat("es-AR", {
      style: "currency",

      currency: "ARS",
    }).format(Number(value));
  }

  // MOSTRAR DATOS DEL CLIENTE

  function renderUser(user) {
    const name = user.name || user.nombre || "Cliente";

    $("#profile-greeting").textContent = `Hola, ${name.split(" ")[0]}.`;

    $("#profile-name").textContent = name;

    $("#profile-email").textContent = user.email || "No disponible";
  }

  // CALCULAR ESTADÍSTICAS

  function renderStats(reservations) {
    const now = new Date();

    const upcoming = reservations.filter(
      (item) =>
        ["pendiente", "confirmada"].includes(item.estado) &&
        parseDate(item.inicio) >= now,
    );

    const completed = reservations.filter(
      (item) => item.estado === "completada",
    );

    const cancelled = reservations.filter(
      (item) => item.estado === "cancelada",
    );

    $("#stat-upcoming").textContent = upcoming.length;

    $("#stat-completed").textContent = completed.length;

    $("#stat-cancelled").textContent = cancelled.length;
  }

  // CREAR ELEMENTOS HTML DE FORMA SEGURA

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

  function canCancel(reservation) {
    const now = new Date();

    const start = parseDate(reservation.inicio);

    if (start <= now) {
      return false;
    }

    if (reservation.estado === "pendiente") {
      return true;
    }

    if (reservation.estado === "confirmada") {
      const hoursRemaining = (start.getTime() - now.getTime()) / 3600000;

      return hoursRemaining >= 24;
    }

    return false;
  }

  async function cancelReservation(reservationId, button) {
    const confirmed = window.confirm(
      "¿Estás segura de que querés cancelar este turno?",
    );

    if (!confirmed) {
      return;
    }

    button.disabled = true;
    button.textContent = "Cancelando...";

    const message = $("#profile-message");

    message.textContent = "";

    try {
      const result = await request("/reservas/cancelar", {
        method: "POST",

        body: JSON.stringify({
          id_reserva: reservationId,
        }),
      });

      message.textContent = result.message;
      message.style.color = "#287749";

      try {
        await loadReservations();
      } catch (error) {
        message.textContent =
          "El turno fue cancelado. Recargá la página para actualizar el historial.";
      }
    } catch (error) {
      message.textContent = error.message;
      message.style.color = "#a33d4d";

      button.disabled = false;
      button.textContent = "Cancelar turno";
    }
  }

  // MOSTRAR LAS RESERVAS

  function renderReservations(reservations) {
    const container = $("#reservation-list");

    container.replaceChildren();

    if (!reservations.length) {
      container.appendChild(
        createElement(
          "p",
          "profile-empty",
          "Todavía no tenés reservas registradas.",
        ),
      );

      return;
    }

    const validStates = ["pendiente", "confirmada", "completada", "cancelada"];

    reservations.forEach((reservation) => {
      const card = createElement("article", "reservation-item");

      const header = createElement("div", "reservation-header");

      const title = createElement("h3", "", reservation.servicio);

      const state = validStates.includes(reservation.estado)
        ? reservation.estado
        : "desconocido";

      const status = createElement(
        "span",
        `reservation-status status-${state}`,
        state,
      );

      header.append(title, status);

      const professional = createElement(
        "p",
        "",
        `Profesional: ${reservation.profesional_nombres} ${reservation.profesional_apellidos}`,
      );

      const date = createElement(
        "p",
        "",
        `Fecha: ${formatDate(reservation.inicio)}`,
      );

      const time = createElement(
        "p",
        "",
        `Horario: ${formatTime(reservation.inicio)} – ${formatTime(reservation.fin)}`,
      );

      const price = createElement(
        "div",
        "reservation-price",
        formatPrice(reservation.precio_acordado),
      );

      card.append(header, professional, date, time, price);

      if (canCancel(reservation)) {
        const cancelButton = createElement(
          "button",
          "reservation-cancel",
          "Cancelar turno",
        );

        cancelButton.type = "button";

        cancelButton.addEventListener("click", () => {
          cancelReservation(reservation.id_reserva, cancelButton);
        });

        card.appendChild(cancelButton);
      }
      container.appendChild(card);
    });
  }

  // CONSULTAR RESERVAS DEL CLIENTE

  async function loadReservations() {
    const result = await request("/reservas/mis-reservas");

    const reservations = Array.isArray(result.data) ? result.data : [];

    renderStats(reservations);

    renderReservations(reservations);
  }

  // CERRAR SESIÓN

  $("#profile-logout").addEventListener("click", async () => {
    const button = $("#profile-logout");

    button.disabled = true;

    try {
      await request("/auth/logout", {
        method: "POST",

        body: "{}",
      });

      location.replace("./index.html");
    } catch (error) {
      $("#profile-message").textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });

  // INICIALIZAR EL PERFIL

  async function initialize() {
    try {
      const result = await request("/auth/me");

      const user = result.user;

      if (!user) {
        location.replace("./cuenta.html");

        return;
      }

      if (user.role === "admin") {
        location.replace("./admin/dashboard.html");

        return;
      }

      if (user.role !== "cliente") {
        location.replace("./cuenta.html");

        return;
      }

      renderUser(user);

      $("#profile-content").hidden = false;

      await loadReservations();
    } catch (error) {
      if (error.status === 401) {
        location.replace("./cuenta.html");

        return;
      }

      $("#profile-message").textContent = error.message;
    }
  }

  initialize();
})();
