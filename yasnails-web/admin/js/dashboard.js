(() => {
  const {
    $,
    api,
    notify,
    requireAdmin,
    escapeHTML,
    formatDate,
    today,
    getRows,
    statusBadge,
  } = window.Admin;

  function renderSummary(reservations) {
    const states = ["pendiente", "confirmada", "completada", "cancelada"];

    const labels = {
      pendiente: "Pendientes",
      confirmada: "Confirmadas",
      completada: "Completadas",
      cancelada: "Canceladas",
    };

    $("#reservation-summary").innerHTML = states
      .map((state) => {
        const count = reservations.filter(
          (item) => item.estado === state,
        ).length;

        const percentage = reservations.length
          ? (count / reservations.length) * 100
          : 0;

        return `
                    <div class="summary-item">

                        <div class="summary-row">

                            <span>${labels[state]}</span>

                            <strong>${count}</strong>

                        </div>

                        <div class="progress-track">

                            <div
                                class="progress-fill ${state}"
                                style="width:${percentage}%">
                            </div>

                        </div>

                    </div>
                `;
      })
      .join("");
  }

  function renderRecent(reservations, clients, professionals, services) {
    const clientMap = new Map(
      clients.map((item) => [
        Number(item.id_cliente),
        `${item.nombres} ${item.apellidos}`,
      ]),
    );

    const professionalMap = new Map(
      professionals.map((item) => [
        Number(item.id_profesional),
        `${item.nombres} ${item.apellidos}`,
      ]),
    );

    const serviceMap = new Map(
      services.map((item) => [Number(item.id_servicios), item.nombre]),
    );

    const recent = [...reservations]

      .sort((a, b) => Number(b.id_reserva) - Number(a.id_reserva))

      .slice(0, 6);

    const tbody = $("#recent-reservations");

    if (!recent.length) {
      tbody.innerHTML = `
                <tr>
                    <td colspan="6" class="empty">
                        No hay reservas registradas.
                    </td>
                </tr>
            `;

      return;
    }

    tbody.innerHTML = recent
      .map(
        (item) => `

            <tr>

                <td>#${Number(item.id_reserva)}</td>

                <td>
                    ${escapeHTML(
                      clientMap.get(Number(item.id_cliente)) ||
                        "Sin información",
                    )}
                </td>

                <td>
                    ${escapeHTML(
                      professionalMap.get(Number(item.id_profesional)) ||
                        "Sin información",
                    )}
                </td>

                <td>
                    ${escapeHTML(
                      serviceMap.get(Number(item.id_servicio)) ||
                        "Sin información",
                    )}
                </td>

                <td>
                    ${escapeHTML(formatDate(item.inicio))}
                </td>

                <td>
                    ${statusBadge(item.estado)}
                </td>

            </tr>

        `,
      )
      .join("");
  }

  async function loadDashboard() {
    const results = await Promise.all([
      api("/reservas"),

      api("/clientes"),

      api("/profesionales"),

      api("/servicios"),

      api("/categorias"),
    ]);

    const [reservations, clients, professionals, services, categories] =
      results.map(getRows);

    $("#today-reservations").textContent = reservations.filter(
      (item) =>
        String(item.inicio).slice(0, 10) === today() &&
        item.estado !== "cancelada",
    ).length;

    $("#pending-reservations").textContent = reservations.filter(
      (item) => item.estado === "pendiente",
    ).length;

    $("#active-professionals").textContent = professionals.filter(
      (item) => Number(item.activo) === 1,
    ).length;

    $("#total-clients").textContent = clients.length;

    $("#total-services").textContent = services.length;

    $("#active-services").textContent = services.filter(
      (item) => Number(item.activo) === 1,
    ).length;

    $("#total-categories").textContent = categories.length;

    renderSummary(reservations);

    renderRecent(reservations, clients, professionals, services);
  }

  async function initialize() {
    try {
      await requireAdmin();

      $("#dashboard-date").textContent = new Intl.DateTimeFormat("es-AR", {
        dateStyle: "full",

        timeZone: "America/Argentina/Buenos_Aires",
      }).format(new Date());

      await loadDashboard();
    } catch (error) {
      notify(error.message);
    }
  }

  initialize();
})();
