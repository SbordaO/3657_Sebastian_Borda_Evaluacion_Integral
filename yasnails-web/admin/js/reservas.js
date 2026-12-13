(() => {
  const {
    $,
    api,
    notify,
    requireAdmin,
    escapeHTML,
    formatDate,
    parseDate,
    getRows,
    statusBadge,
  } = window.Admin;

  const tbody = $("#reservations-body");

  let reservations = [];

  let clients = new Map();

  let professionals = new Map();

  let services = new Map();

  function renderStats() {
    const counters = {
      pendiente: "#count-pending",

      confirmada: "#count-confirmed",

      completada: "#count-completed",

      cancelada: "#count-cancelled",
    };

    Object.entries(counters).forEach(([state, selector]) => {
      $(selector).textContent = reservations.filter(
        (item) => item.estado === state,
      ).length;
    });
  }

  function renderProfessionalFilter() {
    const select = $("#filter-professional");

    const previousValue = select.value;

    select.innerHTML =
      `
            <option value="">Todas</option>
        ` +
      [...professionals.entries()]
        .map(
          ([id, name]) => `

                <option value="${Number(id)}">

                    ${escapeHTML(name)}

                </option>

            `,
        )
        .join("");

    select.value = previousValue;
  }

  function getClientName(item) {
    return clients.get(Number(item.id_cliente)) || "Sin información";
  }

  function getProfessionalName(item) {
    return professionals.get(Number(item.id_profesional)) || "Sin información";
  }

  function getServiceName(item) {
    return services.get(Number(item.id_servicio)) || "Sin información";
  }

  function renderActions(item) {
    const id = Number(item.id_reserva);

    const actions = [];

    if (item.estado === "pendiente") {
      actions.push(`

                <button
                    class="icon-btn action-confirm"
                    data-action="confirmar"
                    data-id="${id}"
                    type="button">

                    Confirmar

                </button>

            `);
    }

    if (item.estado === "confirmada" && parseDate(item.fin) <= new Date()) {
      actions.push(`

                <button
                    class="icon-btn action-complete"
                    data-action="completada"
                    data-id="${id}"
                    type="button">

                    Completar

                </button>

            `);
    }

    if (["pendiente", "confirmada"].includes(item.estado)) {
      actions.push(`

                <button
                    class="icon-btn delete"
                    data-action="cancelada"
                    data-id="${id}"
                    type="button">

                    Cancelar

                </button>

            `);
    }

    return actions.length
      ? `<div class="row-actions">
                ${actions.join("")}
               </div>`
      : '<span class="muted">Sin acciones</span>';
  }

  function filterReservations() {
    const search = $("#filter-search").value.trim().toLowerCase();

    const date = $("#filter-date").value;

    const status = $("#filter-status").value;

    const professional = $("#filter-professional").value;

    return reservations.filter((item) => {
      const searchable = [
        getClientName(item),

        getProfessionalName(item),

        getServiceName(item),

        item.id_reserva,
      ]
        .join(" ")
        .toLowerCase();

      return (
        (!search || searchable.includes(search)) &&
        (!date || String(item.inicio).slice(0, 10) === date) &&
        (!status || item.estado === status) &&
        (!professional || Number(item.id_profesional) === Number(professional))
      );
    });
  }

  function renderReservations() {
    const filtered = filterReservations();

    $("#results-count").textContent =
      `${filtered.length} de ${reservations.length} reservas`;

    if (!filtered.length) {
      tbody.innerHTML = `
                <tr>
                    <td colspan="8" class="empty">
                        No se encontraron reservas.
                    </td>
                </tr>
            `;

      return;
    }

    tbody.innerHTML = filtered
      .map(
        (item) => `

            <tr>

                <td>#${Number(item.id_reserva)}</td>

                <td class="service-name">
                    ${escapeHTML(getClientName(item))}
                </td>

                <td>
                    ${escapeHTML(getProfessionalName(item))}
                </td>

                <td>
                    ${escapeHTML(getServiceName(item))}
                </td>

                <td>

                    <div>
                        ${escapeHTML(formatDate(item.inicio))}
                    </div>

                    <div class="service-description">
                        Hasta ${escapeHTML(formatDate(item.fin))}
                    </div>

                </td>

                <td>
                    ${escapeHTML(item.precio_acordado)}
                </td>

                <td>
                    ${statusBadge(item.estado)}
                </td>

                <td>
                    ${renderActions(item)}
                </td>

            </tr>

        `,
      )
      .join("");
  }

  async function loadData() {
    const results = await Promise.all([
      api("/reservas"),

      api("/clientes"),

      api("/profesionales"),

      api("/servicios"),
    ]);

    const [reservationRows, clientRows, professionalRows, serviceRows] =
      results.map(getRows);

    reservations = reservationRows.sort(
      (a, b) => Number(b.id_reserva) - Number(a.id_reserva),
    );

    clients = new Map(
      clientRows.map((item) => [
        Number(item.id_cliente),

        `${item.nombres} ${item.apellidos}`,
      ]),
    );

    professionals = new Map(
      professionalRows.map((item) => [
        Number(item.id_profesional),

        `${item.nombres} ${item.apellidos}`,
      ]),
    );

    services = new Map(
      serviceRows.map((item) => [Number(item.id_servicios), item.nombre]),
    );

    renderStats();

    renderProfessionalFilter();

    renderReservations();
  }

  async function changeStatus(id, action, button) {
    const item = reservations.find((row) => Number(row.id_reserva) === id);

    if (!item) return;

    const messages = {
      confirmar:
        parseDate(item.fin) <= new Date()
          ? "El turno ya finalizó. ¿Confirmás que fue atendido?"
          : "¿Confirmás esta reserva?",

      completada: "¿Confirmás que el servicio fue realizado?",

      cancelada: "¿Deseás cancelar esta reserva?",
    };

    if (!messages[action]) return;

    if (!window.confirm(messages[action])) {
      return;
    }

    button.disabled = true;

    const originalText = button.textContent;

    button.textContent = "Procesando...";

    try {
      const endpoint =
        action === "confirmar" ? "/reservas/confirmar" : "/reservas/gestionar";

      const payload = {
        id_reserva: id,
      };

      if (action !== "confirmar") {
        payload.estado = action;
      }

      const result = await api(endpoint, {
        method: "POST",

        body: JSON.stringify(payload),
      });

      notify(result.message);

      try {
        await loadData();
      } catch (error) {
        notify(
          "Estado actualizado. Recargá la página para visualizar el cambio.",
        );
      }
    } catch (error) {
      notify(error.message);

      button.disabled = false;

      button.textContent = originalText;
    }
  }

  $("#filter-search").addEventListener("input", renderReservations);

  ["#filter-date", "#filter-status", "#filter-professional"].forEach(
    (selector) => {
      $(selector).addEventListener("change", renderReservations);
    },
  );

  $("#clear-filters").addEventListener("click", () => {
    $("#filter-search").value = "";

    $("#filter-date").value = "";

    $("#filter-status").value = "";

    $("#filter-professional").value = "";

    renderReservations();
  });

  $("#refresh-button").addEventListener("click", () => {
    loadData().catch((error) => notify(error.message));
  });

  tbody.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-action]");

    if (!button) return;

    changeStatus(
      Number(button.dataset.id),

      button.dataset.action,

      button,
    );
  });

  async function initialize() {
    try {
      await requireAdmin();

      await loadData();
    } catch (error) {
      notify(error.message);
    }
  }

  initialize();
})();
