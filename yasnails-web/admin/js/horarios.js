(() => {
  "use strict";

  const {
    $,
    api,
    notify,
    requireAdmin,
    escapeHTML,
    parseDate,
    formatDate,
    getRows,
  } = window.Admin;

  const DAYS = [
    "",
    "Lunes",
    "Martes",
    "Miércoles",
    "Jueves",
    "Viernes",
    "Sábado",
    "Domingo",
  ];

  let professionals = [];
  let schedules = [];
  let blocks = [];

  let professionalId = null;
  let busy = false;

  // =========================================
  // FUNCIONES AUXILIARES
  // =========================================

  function isActive(item) {
    return Number(item.activo) === 1;
  }

  function isExpired(block) {
    return parseDate(block.fin).getTime() <= Date.now();
  }

  function isCurrent(block) {
    return isActive(block) && !isExpired(block);
  }

  function showError(message = "") {
    const element = $("#schedule-error");

    element.textContent = message;
    element.hidden = !message;
  }

  function setBusy(value) {
    busy = value;

    $("#professional-select").disabled = value || professionals.length === 0;

    $("#refresh-button").disabled = value || !professionalId;

    document.querySelectorAll("#schedule-content button").forEach((button) => {
      button.disabled = value || button.dataset.locked === "true";
    });
  }

  function formatTime(value) {
    const time = String(value || "");

    return time.endsWith(":00") ? time.slice(0, 5) : time;
  }

  function toDateTimeInput(value) {
    return String(value || "")
      .replace(" ", "T")
      .slice(0, 19);
  }

  function normalizeDateTime(value) {
    const normalized = value.replace("T", " ");

    return normalized.length === 16 ? `${normalized}:00` : normalized;
  }

  function normalizeTime(value) {
    return value.length === 5 ? `${value}:00` : value;
  }

  function emptyRow(message, columns = 5) {
    return `
            <tr>
                <td colspan="${columns}" class="empty">
                    ${escapeHTML(message)}
                </td>
            </tr>
        `;
  }

  function statusPill(active, label = null) {
    return `
            <span class="pill ${active ? "" : "off"}">
                ${escapeHTML(label || (active ? "Activo" : "Inactivo"))}
            </span>
        `;
  }

  // =========================================
  // PROFESIONALES
  // =========================================

  async function loadProfessionals() {
    const result = await api("/profesionales/administracion");

    professionals = getRows(result);

    const select = $("#professional-select");

    select.replaceChildren();

    if (!professionals.length) {
      const option = document.createElement("option");

      option.value = "";
      option.textContent = "No hay profesionales registradas";

      select.append(option);

      professionalId = null;

      $("#schedule-content").hidden = true;

      return;
    }

    professionals.forEach((professional) => {
      const option = document.createElement("option");

      option.value = professional.id_profesional;

      const name = [professional.nombres, professional.apellidos]
        .filter(Boolean)
        .join(" ");

      option.textContent = isActive(professional) ? name : `${name} (Inactiva)`;

      select.append(option);
    });

    const initialProfessional =
      professionals.find(isActive) || professionals[0];

    select.value = initialProfessional.id_profesional;

    professionalId = Number(select.value);
  }

  // =========================================
  // INDICADORES
  // =========================================

  function renderStats() {
    const activeSchedules = schedules.filter(isActive);

    const workingDays = new Set(
      activeSchedules.map((schedule) => Number(schedule.dia_semana)),
    );

    $("#active-schedules").textContent = activeSchedules.length;

    $("#working-days").textContent = workingDays.size;

    $("#active-blocks").textContent = blocks.filter(isCurrent).length;
  }

  // =========================================
  // VISTA SEMANAL
  // =========================================

  function renderWeek() {
    $("#weekly-schedule").innerHTML = DAYS.slice(1)
      .map((day, index) => {
        const dayNumber = index + 1;

        const daySchedules = schedules
          .filter(
            (schedule) =>
              isActive(schedule) && Number(schedule.dia_semana) === dayNumber,
          )
          .sort((a, b) => a.hora_inicio.localeCompare(b.hora_inicio));

        const content = daySchedules.length
          ? daySchedules
              .map(
                (schedule) => `
                        <span class="schedule-shift">
                            ${escapeHTML(formatTime(schedule.hora_inicio))}
                            –
                            ${escapeHTML(formatTime(schedule.hora_fin))}
                        </span>
                    `,
              )
              .join("")
          : `<span class="schedule-rest">Descanso</span>`;

        return `
                    <article class="schedule-day">
                        <strong>${day}</strong>

                        <div class="schedule-shifts">
                            ${content}
                        </div>
                    </article>
                `;
      })
      .join("");
  }

  // =========================================
  // TABLA DE HORARIOS
  // =========================================

  function renderSchedules() {
    const table = $("#schedule-table");

    if (!schedules.length) {
      table.innerHTML = emptyRow("No hay horarios registrados.");

      return;
    }

    table.innerHTML = schedules
      .map((schedule) => {
        const id = Number(schedule.id_horario);
        const active = isActive(schedule);

        return `
                <tr>
                    <td>
                        <strong>
                            ${escapeHTML(DAYS[schedule.dia_semana] || "—")}
                        </strong>
                    </td>

                    <td>
                        ${escapeHTML(formatTime(schedule.hora_inicio))}
                    </td>

                    <td>
                        ${escapeHTML(formatTime(schedule.hora_fin))}
                    </td>

                    <td>
                        ${statusPill(active)}
                    </td>

                    <td>
                        <div class="row-actions">

                            <button class="icon-btn"
                                    type="button"
                                    data-action="edit"
                                    data-id="${id}">
                                Editar
                            </button>

                            <button class="icon-btn"
                                    type="button"
                                    data-action="toggle"
                                    data-id="${id}">
                                ${active ? "Desactivar" : "Activar"}
                            </button>

                        </div>
                    </td>
                </tr>
            `;
      })
      .join("");
  }

  // =========================================
  // TABLA DE BLOQUEOS
  // =========================================

  function renderBlocks() {
    const filter = $("#block-filter").value;

    const filtered = blocks.filter((block) => {
      switch (filter) {
        case "current":
          return isCurrent(block);

        case "inactive":
          return !isActive(block);

        case "expired":
          return isActive(block) && isExpired(block);

        default:
          return true;
      }
    });

    const table = $("#block-table");

    if (!filtered.length) {
      table.innerHTML = emptyRow("No hay bloqueos para mostrar.");

      return;
    }

    table.innerHTML = filtered
      .map((block) => {
        const id = Number(block.id_bloqueo);
        const active = isActive(block);
        const expired = isExpired(block);

        const label = !active ? "Inactivo" : expired ? "Finalizado" : "Vigente";

        const cannotActivate = !active && expired;

        return `
                <tr>

                    <td>${escapeHTML(formatDate(block.inicio))}</td>

                    <td>${escapeHTML(formatDate(block.fin))}</td>

                    <td>
                        <div class="schedule-reason">
                            ${escapeHTML(block.motivo || "Sin motivo")}
                        </div>
                    </td>

                    <td>
                        ${statusPill(active && !expired, label)}
                    </td>

                    <td>
                        <div class="row-actions">

                            <button class="icon-btn"
                                    type="button"
                                    data-action="edit"
                                    data-id="${id}">
                                Editar
                            </button>

                            <button class="icon-btn"
                                    type="button"
                                    data-action="toggle"
                                    data-id="${id}"
                                    data-locked="${cannotActivate}"
                                    ${cannotActivate ? "disabled" : ""}>
                                ${active ? "Desactivar" : "Activar"}
                            </button>

                        </div>
                    </td>

                </tr>
            `;
      })
      .join("");
  }

  // =========================================
  // CARGAR AGENDA
  // =========================================

  async function loadAgenda() {
    if (!professionalId) return;

    const [scheduleResult, blockResult] = await Promise.all([
      api(`/profesionales/${professionalId}/horarios`),

      api(`/profesionales/${professionalId}/bloqueos`),
    ]);

    schedules = getRows(scheduleResult);
    blocks = getRows(blockResult);

    renderStats();
    renderWeek();
    renderSchedules();
    renderBlocks();

    $("#schedule-content").hidden = false;
  }

  // =========================================
  // FORMULARIO DE HORARIOS
  // =========================================

  function resetScheduleForm() {
    $("#schedule-form").reset();

    $("#schedule-id").value = "";

    $("#schedule-form-title").textContent = "Agregar horario";

    $("#schedule-cancel").hidden = true;
  }

  function editSchedule(id) {
    const schedule = schedules.find((item) => Number(item.id_horario) === id);

    if (!schedule) return;

    $("#schedule-id").value = id;

    $("#schedule-day").value = schedule.dia_semana;

    $("#schedule-start").value = schedule.hora_inicio;

    $("#schedule-end").value = schedule.hora_fin;

    $("#schedule-form-title").textContent = "Editar horario";

    $("#schedule-cancel").hidden = false;

    $("#schedule-form").scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
  }

  async function saveSchedule(event) {
    event.preventDefault();

    if (busy || !professionalId) return;

    const id = $("#schedule-id").value;

    const data = {
      dia_semana: Number($("#schedule-day").value),

      hora_inicio: normalizeTime($("#schedule-start").value),

      hora_fin: normalizeTime($("#schedule-end").value),
    };

    if (data.hora_inicio >= data.hora_fin) {
      showError("La hora de fin debe ser posterior a la de inicio.");

      return;
    }

    await executeAction(async () => {
      const result = await api(
        id ? `/horarios/${id}` : `/profesionales/${professionalId}/horarios`,
        {
          method: id ? "PATCH" : "POST",
          body: JSON.stringify(data),
        },
      );

      resetScheduleForm();

      return result.message || "Horario guardado.";
    });
  }

  async function toggleSchedule(id) {
    const schedule = schedules.find((item) => Number(item.id_horario) === id);

    if (!schedule || busy) return;

    const active = isActive(schedule) ? 0 : 1;

    const confirmed = window.confirm(
      `¿Querés ${active ? "activar" : "desactivar"} este horario?`,
    );

    if (!confirmed) return;

    await executeAction(async () => {
      const result = await api(`/horarios/${id}/estado`, {
        method: "PATCH",
        body: JSON.stringify({
          activo: active,
        }),
      });

      return result.message || "Horario actualizado.";
    });
  }

  // =========================================
  // FORMULARIO DE BLOQUEOS
  // =========================================

  function resetBlockForm() {
    $("#block-form").reset();

    $("#block-id").value = "";

    $("#block-form-title").textContent = "Agregar bloqueo";

    $("#block-cancel").hidden = true;
  }

  function editBlock(id) {
    const block = blocks.find((item) => Number(item.id_bloqueo) === id);

    if (!block) return;

    $("#block-id").value = id;

    $("#block-start").value = toDateTimeInput(block.inicio);

    $("#block-end").value = toDateTimeInput(block.fin);

    $("#block-reason").value = block.motivo || "";

    $("#block-form-title").textContent = "Editar bloqueo";

    $("#block-cancel").hidden = false;

    $("#block-form").scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
  }

  async function saveBlock(event) {
    event.preventDefault();

    if (busy || !professionalId) return;

    const id = $("#block-id").value;

    const data = {
      inicio: normalizeDateTime($("#block-start").value),

      fin: normalizeDateTime($("#block-end").value),

      motivo: $("#block-reason").value.trim() || null,
    };

    if (data.inicio >= data.fin) {
      showError("La fecha de fin debe ser posterior a la de inicio.");

      return;
    }

    await executeAction(async () => {
      const result = await api(
        id ? `/bloqueos/${id}` : `/profesionales/${professionalId}/bloqueos`,
        {
          method: id ? "PATCH" : "POST",
          body: JSON.stringify(data),
        },
      );

      resetBlockForm();

      return result.message || "Bloqueo guardado.";
    });
  }

  async function toggleBlock(id) {
    const block = blocks.find((item) => Number(item.id_bloqueo) === id);

    if (!block || busy) return;

    const active = isActive(block) ? 0 : 1;

    if (active && isExpired(block)) {
      showError("No se puede activar un bloqueo finalizado.");

      return;
    }

    const confirmed = window.confirm(
      `¿Querés ${active ? "activar" : "desactivar"} este bloqueo?`,
    );

    if (!confirmed) return;

    await executeAction(async () => {
      const result = await api(`/bloqueos/${id}/estado`, {
        method: "PATCH",
        body: JSON.stringify({
          activo: active,
        }),
      });

      return result.message || "Bloqueo actualizado.";
    });
  }

  // =========================================
  // OPERACIONES Y ERRORES
  // =========================================

  async function executeAction(action) {
    if (busy) return;

    setBusy(true);
    showError();

    let saved = false;

    try {
      const message = await action();

      saved = true;

      await loadAgenda();

      notify(message);
    } catch (error) {
      if (saved) {
        $("#schedule-content").hidden = true;

        showError(
          "El cambio se guardó, pero no se pudo actualizar la agenda. Presioná Actualizar.",
        );
      } else {
        showError(error.message);
      }
    } finally {
      setBusy(false);
    }
  }

  async function refreshAgenda() {
    if (busy || !professionalId) return;

    setBusy(true);
    showError();

    $("#schedule-content").hidden = true;

    try {
      await loadAgenda();
    } catch (error) {
      showError(error.message);
    } finally {
      setBusy(false);
    }
  }

  // =========================================
  // EVENTOS
  // =========================================

  $("#professional-select").addEventListener("change", async (event) => {
    if (busy) return;

    professionalId = Number(event.target.value);

    schedules = [];
    blocks = [];

    resetScheduleForm();
    resetBlockForm();

    await refreshAgenda();
  });

  $("#refresh-button").addEventListener("click", refreshAgenda);

  $("#schedule-form").addEventListener("submit", saveSchedule);

  $("#block-form").addEventListener("submit", saveBlock);

  $("#schedule-cancel").addEventListener("click", resetScheduleForm);

  $("#block-cancel").addEventListener("click", resetBlockForm);

  $("#block-filter").addEventListener("change", () => {
    renderBlocks();
    setBusy(busy);
  });

  $("#schedule-table").addEventListener("click", (event) => {
    const button = event.target.closest("button[data-action]");

    if (!button || busy) return;

    const id = Number(button.dataset.id);

    if (button.dataset.action === "edit") {
      editSchedule(id);
    }

    if (button.dataset.action === "toggle") {
      toggleSchedule(id);
    }
  });

  $("#block-table").addEventListener("click", (event) => {
    const button = event.target.closest("button[data-action]");

    if (!button || busy) return;

    const id = Number(button.dataset.id);

    if (button.dataset.action === "edit") {
      editBlock(id);
    }

    if (button.dataset.action === "toggle") {
      toggleBlock(id);
    }
  });

  // =========================================
  // INICIALIZACIÓN
  // =========================================

  async function initialize() {
    setBusy(true);

    try {
      await requireAdmin();

      await loadProfessionals();

      if (professionalId) {
        await loadAgenda();
      }
    } catch (error) {
      showError(error.message);
    } finally {
      setBusy(false);
    }
  }

  initialize();
})();
