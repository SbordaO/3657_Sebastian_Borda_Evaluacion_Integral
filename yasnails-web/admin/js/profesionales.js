(() => {
  const { $, api, notify, requireAdmin, escapeHTML, getRows } = window.Admin;

  let professionals = [];
  let busy = false;
  let servicesRequest = 0;

  const list = $("#professionals-list");

  const professionalDialog = $("#professional-dialog");
  const servicesDialog = $("#services-dialog");
  const accountDialog = $("#account-dialog");

  // =========================================
  // FUNCIONES AUXILIARES
  // =========================================

  function isActive(value) {
    return Number(value) === 1;
  }

  function hasAccount(professional) {
    return Number(professional.id_usuario) > 0;
  }

  function fullName(professional) {
    return [professional.nombres, professional.apellidos]
      .filter(Boolean)
      .join(" ");
  }

  function findProfessional(id) {
    return professionals.find(
      (item) => Number(item.id_profesional) === Number(id),
    );
  }

  function initials(professional) {
    const first = String(professional.nombres || "").trim();
    const last = String(professional.apellidos || "").trim();

    return `${first.charAt(0)}${last.charAt(0)}`.toUpperCase();
  }

  function normalize(value) {
    return String(value ?? "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();
  }

  function showError(selector, message = "") {
    const element = $(selector);

    element.textContent = message;
    element.classList.toggle("show", Boolean(message));
  }

  function openDialog(dialog) {
    if (!dialog.open) {
      dialog.showModal();
    }
  }

  function closeDialog(dialog) {
    if (!busy && dialog.open) {
      dialog.close();
    }
  }

  function request(path, method, payload) {
    return api(path, {
      method,
      body: JSON.stringify(payload),
    });
  }

  function validatePassword(password, confirmation) {
    if (password !== confirmation) {
      throw new Error("Las contraseñas no coinciden.");
    }

    const bytes = new TextEncoder().encode(password).length;

    if (bytes < 10 || bytes > 72 || password.includes("\0")) {
      throw new Error("La contraseña debe tener entre 10 y 72 bytes válidos.");
    }
  }

  // =========================================
  // ESTADÍSTICAS
  // =========================================

  function renderStats() {
    $("#total-professionals").textContent = professionals.length;

    $("#active-professionals").textContent = professionals.filter((item) =>
      isActive(item.activo),
    ).length;

    $("#active-accounts").textContent = professionals.filter(
      (item) => hasAccount(item) && isActive(item.cuenta_activa),
    ).length;
  }

  // =========================================
  // FILTROS
  // =========================================

  function filterProfessionals() {
    const search = normalize($("#filter-search").value);

    const status = $("#filter-status").value;

    const account = $("#filter-account").value;

    return professionals.filter((professional) => {
      const searchable = normalize(
        [
          professional.nombres,
          professional.apellidos,
          professional.email,
          professional.email_cuenta,
          professional.especialidad,
        ].join(" "),
      );

      const active = isActive(professional.activo);

      const accountExists = hasAccount(professional);

      const accountActive =
        accountExists && isActive(professional.cuenta_activa);

      if (!searchable.includes(search)) {
        return false;
      }

      if (status === "active" && !active) {
        return false;
      }

      if (status === "inactive" && active) {
        return false;
      }

      if (account === "enabled" && !accountActive) {
        return false;
      }

      if (account === "disabled" && (!accountExists || accountActive)) {
        return false;
      }

      if (account === "none" && accountExists) {
        return false;
      }

      return true;
    });
  }

  // =========================================
  // MOSTRAR PROFESIONALES
  // =========================================

  function renderProfessionals() {
    const filtered = filterProfessionals();

    $("#results-count").textContent =
      `${filtered.length} de ${professionals.length} profesionales`;

    if (!filtered.length) {
      list.innerHTML = `
                <p class="empty">
                    No se encontraron profesionales.
                </p>
            `;

      return;
    }

    list.innerHTML = filtered
      .map((professional) => {
        const id = Number(professional.id_profesional);

        const active = isActive(professional.activo);

        const accountExists = hasAccount(professional);

        const accountActive =
          accountExists && isActive(professional.cuenta_activa);

        let accountLabel = "Sin cuenta";

        if (accountExists) {
          accountLabel = accountActive
            ? "Cuenta habilitada"
            : "Cuenta deshabilitada";
        }

        return `
                <article class="professional-card">

                    <div class="professional-identity">

                        <div class="professional-avatar">
                            ${escapeHTML(initials(professional))}
                        </div>

                        <div class="professional-information">

                            <h3>
                                ${escapeHTML(fullName(professional))}
                            </h3>

                            <p class="professional-specialty">
                                ${escapeHTML(
                                  professional.especialidad ||
                                    "Sin especialidad registrada",
                                )}
                            </p>

                            <p class="professional-email">
                                ${escapeHTML(
                                  professional.email || "Sin correo registrado",
                                )}
                            </p>

                            <span class="muted">
                                Profesional #${id}
                            </span>

                        </div>

                    </div>

                    <div class="professional-management">

                        <div class="professional-status">

                            <span class="pill ${active ? "" : "off"}">
                                ${active ? "Activa" : "Inactiva"}
                            </span>

                            <span class="pill ${accountActive ? "" : "off"}">
                                ${accountLabel}
                            </span>

                        </div>

                        <div class="row-actions">

                            <button
                                class="icon-btn"
                                data-action="edit"
                                data-id="${id}"
                                type="button">
                                Editar
                            </button>

                            <button
                                class="icon-btn"
                                data-action="services"
                                data-id="${id}"
                                type="button">
                                Servicios
                            </button>

                            <button
                                class="icon-btn"
                                data-action="account"
                                data-id="${id}"
                                type="button">
                                Cuenta
                            </button>

                            <button
                                class="icon-btn ${active ? "delete" : "action-complete"}"
                                data-action="status"
                                data-id="${id}"
                                type="button">

                                ${active ? "Desactivar" : "Activar"}

                            </button>

                        </div>

                    </div>

                </article>
            `;
      })
      .join("");
  }

  // =========================================
  // CARGAR INFORMACIÓN
  // =========================================

  async function loadData() {
    const result = await api("/profesionales/administracion");

    professionals = getRows(result);

    professionals.sort((a, b) => fullName(a).localeCompare(fullName(b), "es"));

    renderStats();
    renderProfessionals();
  }

  async function refreshAfterSave() {
    try {
      await loadData();

      return true;
    } catch (error) {
      notify("Operación realizada. Actualizá la página para ver los cambios.");

      return false;
    }
  }

  // =========================================
  // REGISTRAR PROFESIONAL
  // =========================================

  function startCreate() {
    $("#professional-form").reset();

    $("#professional-id").value = "";

    $("#professional-title").textContent = "Nueva profesional";

    $("#save-professional").textContent = "Guardar profesional";

    showError("#professional-error");

    openDialog(professionalDialog);
  }

  // =========================================
  // EDITAR PROFESIONAL
  // =========================================

  function startEdit(id) {
    const professional = findProfessional(id);

    if (!professional) return;

    $("#professional-form").reset();

    $("#professional-id").value = professional.id_profesional;

    $("#first-name").value = professional.nombres || "";

    $("#last-name").value = professional.apellidos || "";

    $("#professional-email").value = professional.email || "";

    $("#specialty").value = professional.especialidad || "";

    $("#professional-title").textContent = "Editar profesional";

    $("#save-professional").textContent = "Guardar cambios";

    showError("#professional-error");

    openDialog(professionalDialog);
  }

  async function saveProfessional(event) {
    event.preventDefault();

    if (busy) return;

    const id = $("#professional-id").value;

    const names = $("#first-name").value.trim();

    const surnames = $("#last-name").value.trim();

    if (!names || !surnames) {
      showError("#professional-error", "Ingresá los nombres y apellidos.");

      return;
    }

    const payload = {
      nombres: names,
      apellidos: surnames,
      email: $("#professional-email").value.trim() || null,
      especialidad: $("#specialty").value.trim() || null,
    };

    // El estado laboral solo se incluye al crear.
    if (!id) {
      payload.activo = 1;
    }

    const button = $("#save-professional");

    busy = true;
    button.disabled = true;

    showError("#professional-error");

    try {
      await request(
        id ? `/profesionales/${id}` : "/profesionales",
        id ? "PATCH" : "POST",
        payload,
      );

      notify(
        id
          ? "Profesional actualizada correctamente."
          : "Profesional registrada correctamente.",
      );

      professionalDialog.close();

      $("#professional-form").reset();

      await refreshAfterSave();
    } catch (error) {
      showError("#professional-error", error.message);
    } finally {
      busy = false;
      button.disabled = false;
    }
  }

  // =========================================
  // ASIGNACIÓN DE SERVICIOS
  // =========================================

  async function startServices(id) {
    const professional = findProfessional(id);

    if (!professional) return;

    const requestId = ++servicesRequest;

    $("#services-professional-id").value = id;

    $("#services-professional").textContent = fullName(professional);

    $("#services-list").innerHTML = `
            <p class="empty">Cargando servicios...</p>
        `;

    $("#save-services").disabled = true;

    showError("#services-error");

    openDialog(servicesDialog);

    try {
      const result = await api(`/profesionales/${id}/servicios`);

      // Ignorar respuestas de ventanas anteriores.
      if (requestId !== servicesRequest || !servicesDialog.open) {
        return;
      }

      const services = getRows(result);

      if (!services.length) {
        $("#services-list").innerHTML = `
                    <p class="empty">
                        No hay servicios registrados.
                    </p>
                `;

        return;
      }

      $("#services-list").innerHTML = services
        .map((service) => {
          const serviceId = Number(service.id_servicios);

          const active = isActive(service.servicio_activo);

          const assigned = isActive(service.asignado);

          return `
                        <label class="assignment-item ${active ? "" : "assignment-disabled"}">

                            <input
                                type="checkbox"
                                name="assigned-service"
                                value="${serviceId}"
                                ${assigned ? "checked" : ""}
                                ${active ? "" : "disabled"}>

                            <div class="assignment-info">

                                <strong>
                                    ${escapeHTML(service.nombre)}
                                </strong>

                                <span>
                                    ${escapeHTML(service.duracion_minutos)}
                                    minutos
                                </span>

                                ${
                                  !active
                                    ? `<span class="muted">
                                        Servicio inactivo
                                        ${assigned ? "· asignación anterior" : ""}
                                       </span>`
                                    : ""
                                }

                            </div>

                            <span class="pill ${active ? "" : "off"}">
                                ${active ? "Disponible" : "Inactivo"}
                            </span>

                        </label>
                    `;
        })
        .join("");

      $("#save-services").disabled = false;
    } catch (error) {
      if (requestId !== servicesRequest) return;

      $("#services-list").innerHTML = "";

      showError("#services-error", error.message);
    }
  }

  async function saveServices(event) {
    event.preventDefault();

    if (busy || $("#save-services").disabled) return;

    const id = Number($("#services-professional-id").value);

    const selected = Array.from(
      document.querySelectorAll(
        '#services-list input[name="assigned-service"]:checked:not(:disabled)',
      ),
    ).map((input) => Number(input.value));

    const inactiveAssigned = document.querySelectorAll(
      "#services-list input:checked:disabled",
    ).length;

    if (
      inactiveAssigned > 0 &&
      !window.confirm(
        "Las asignaciones de servicios inactivos también se quitarán. ¿Continuar?",
      )
    ) {
      return;
    }

    if (
      selected.length === 0 &&
      !window.confirm(
        "La profesional quedará sin servicios asignados. ¿Continuar?",
      )
    ) {
      return;
    }

    const button = $("#save-services");

    busy = true;
    button.disabled = true;

    showError("#services-error");

    try {
      await request(`/profesionales/${id}/servicios`, "PUT", {
        servicios: selected,
      });

      notify("Servicios asignados correctamente.");

      servicesDialog.close();

      await refreshAfterSave();
    } catch (error) {
      showError("#services-error", error.message);
    } finally {
      busy = false;
      button.disabled = false;
    }
  }

  // =========================================
  // GESTIONAR CUENTA
  // =========================================

  function startAccount(id) {
    const professional = findProfessional(id);

    if (!professional) return;

    const accountExists = hasAccount(professional);

    const accountActive = accountExists && isActive(professional.cuenta_activa);

    const professionalActive = isActive(professional.activo);

    $("#account-professional-id").value = id;

    $("#account-professional").textContent = fullName(professional);

    $("#create-account-form").reset();

    $("#password-form").reset();

    $("#password-form").hidden = true;

    $("#create-account-form").hidden = accountExists || !professionalActive;

    $("#existing-account").hidden = !accountExists;

    showError("#account-error");

    if (accountExists) {
      $("#account-summary").innerHTML = `

                <div class="summary-row">
                    <span>Correo de acceso</span>
                    <strong>
                        ${escapeHTML(professional.email_cuenta || "—")}
                    </strong>
                </div>

                <div class="summary-row">
                    <span>Rol</span>
                    <strong>Profesional</strong>
                </div>

                <div class="summary-row">
                    <span>Estado de cuenta</span>

                    <span class="pill ${accountActive ? "" : "off"}">
                        ${accountActive ? "Habilitada" : "Deshabilitada"}
                    </span>
                </div>

            `;

      const toggle = $("#toggle-account");

      toggle.textContent = accountActive
        ? "Deshabilitar cuenta"
        : "Habilitar cuenta";

      toggle.classList.toggle("btn-danger", accountActive);

      toggle.disabled = !accountActive && !professionalActive;

      if (!professionalActive) {
        $("#account-summary").insertAdjacentHTML(
          "beforeend",
          `
                        <p class="category-help">
                            La profesional está inactiva.
                            Activala antes de habilitar su cuenta.
                        </p>
                    `,
        );
      }
    } else {
      $("#account-summary").innerHTML = `

                <p class="panel-intro">
                    ${
                      professionalActive
                        ? "Esta profesional todavía no tiene una cuenta de acceso."
                        : "Activá a la profesional antes de crear su cuenta."
                    }
                </p>

            `;

      $("#account-email").value = professional.email || "";
    }

    openDialog(accountDialog);
  }

  // =========================================
  // CREAR CUENTA
  // =========================================

  async function createAccount(event) {
    event.preventDefault();

    if (busy) return;

    const id = Number($("#account-professional-id").value);

    const email = $("#account-email").value.trim();

    const password = $("#account-password").value;

    const confirmation = $("#account-password-confirm").value;

    showError("#account-error");

    try {
      validatePassword(password, confirmation);
    } catch (error) {
      showError("#account-error", error.message);

      return;
    }

    const button = event.currentTarget.querySelector('button[type="submit"]');

    busy = true;
    button.disabled = true;

    try {
      await request(`/profesionales/${id}/cuenta`, "POST", {
        email,
        password,
      });

      notify("Cuenta profesional creada correctamente.");

      $("#create-account-form").reset();

      accountDialog.close();

      if (await refreshAfterSave()) {
        startAccount(id);
      }
    } catch (error) {
      showError("#account-error", error.message);
    } finally {
      busy = false;
      button.disabled = false;
    }
  }

  // =========================================
  // RESTABLECER CONTRASEÑA
  // =========================================

  async function changePassword(event) {
    event.preventDefault();

    if (busy) return;

    const id = Number($("#account-professional-id").value);

    const password = $("#new-password").value;

    const confirmation = $("#new-password-confirm").value;

    showError("#account-error");

    try {
      validatePassword(password, confirmation);
    } catch (error) {
      showError("#account-error", error.message);

      return;
    }

    const confirmed = window.confirm(
      "¿Restablecer la contraseña? Todas las sesiones anteriores serán revocadas.",
    );

    if (!confirmed) return;

    const button = event.currentTarget.querySelector('button[type="submit"]');

    busy = true;
    button.disabled = true;

    try {
      await request(`/profesionales/${id}/password`, "PATCH", {
        password,
      });

      $("#password-form").reset();

      $("#password-form").hidden = true;

      notify("Contraseña actualizada. Sesiones anteriores revocadas.");
    } catch (error) {
      showError("#account-error", error.message);
    } finally {
      busy = false;
      button.disabled = false;
    }
  }

  // =========================================
  // HABILITAR O DESHABILITAR CUENTA
  // =========================================

  async function toggleAccount() {
    if (busy) return;

    const id = Number($("#account-professional-id").value);

    const professional = findProfessional(id);

    if (!professional || !hasAccount(professional)) {
      return;
    }

    const active = isActive(professional.cuenta_activa);

    const newStatus = active ? 0 : 1;

    if (newStatus === 1 && !isActive(professional.activo)) {
      showError(
        "#account-error",
        "No se puede habilitar la cuenta de una profesional inactiva.",
      );

      return;
    }

    const confirmed = window.confirm(
      active
        ? "¿Deshabilitar la cuenta? Sus sesiones serán revocadas."
        : "¿Habilitar nuevamente la cuenta?",
    );

    if (!confirmed) return;

    const button = $("#toggle-account");

    busy = true;
    button.disabled = true;

    showError("#account-error");

    try {
      await request(`/profesionales/${id}/estado-cuenta`, "PATCH", {
        activo: newStatus,
      });

      notify(
        active
          ? "Cuenta deshabilitada correctamente."
          : "Cuenta habilitada correctamente.",
      );

      accountDialog.close();

      if (await refreshAfterSave()) {
        startAccount(id);
      }
    } catch (error) {
      showError("#account-error", error.message);
    } finally {
      busy = false;

      const current = findProfessional(id);

      button.disabled = Boolean(
        current &&
        !isActive(current.activo) &&
        !isActive(current.cuenta_activa),
      );
    }
  }

  // =========================================
  // ACTIVAR O DESACTIVAR PROFESIONAL
  // =========================================

  async function toggleProfessional(id, button) {
    if (busy) return;

    const professional = findProfessional(id);

    if (!professional) return;

    const active = isActive(professional.activo);

    const newStatus = active ? 0 : 1;

    const name = fullName(professional);

    const confirmed = window.confirm(
      active
        ? `¿Desactivar a ${name}? Su cuenta también será deshabilitada.`
        : `¿Activar a ${name}? Su cuenta deberá habilitarse por separado.`,
    );

    if (!confirmed) return;

    busy = true;
    button.disabled = true;

    try {
      await request(`/profesionales/${id}/estado`, "PATCH", {
        activo: newStatus,
      });

      notify(
        active
          ? "Profesional desactivada correctamente."
          : "Profesional activada correctamente.",
      );

      await refreshAfterSave();
    } catch (error) {
      // Incluye el conflicto por reservas vigentes.
      notify(error.message);
    } finally {
      busy = false;
      button.disabled = false;
    }
  }

  // =========================================
  // EVENTOS
  // =========================================

  $("#new-professional").addEventListener("click", () => {
    if (!busy) startCreate();
  });

  $("#professional-form").addEventListener("submit", saveProfessional);

  $("#services-form").addEventListener("submit", saveServices);

  $("#create-account-form").addEventListener("submit", createAccount);

  $("#password-form").addEventListener("submit", changePassword);

  $("#toggle-account").addEventListener("click", toggleAccount);

  $("#show-password-form").addEventListener("click", () => {
    if (busy) return;

    const form = $("#password-form");

    form.reset();

    form.hidden = !form.hidden;

    showError("#account-error");

    if (!form.hidden) {
      $("#new-password").focus();
    }
  });

  $("#filter-search").addEventListener("input", renderProfessionals);

  $("#filter-status").addEventListener("change", renderProfessionals);

  $("#filter-account").addEventListener("change", renderProfessionals);

  $("#refresh-button").addEventListener("click", async () => {
    if (busy) return;

    busy = true;

    $("#refresh-button").disabled = true;

    try {
      await loadData();

      notify("Listado actualizado.");
    } catch (error) {
      notify(error.message);
    } finally {
      busy = false;

      $("#refresh-button").disabled = false;
    }
  });

  // Eventos de las tarjetas.
  list.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-action]");

    if (!button || button.disabled || busy) return;

    const id = Number(button.dataset.id);

    switch (button.dataset.action) {
      case "edit":
        startEdit(id);
        break;

      case "services":
        startServices(id);
        break;

      case "account":
        startAccount(id);
        break;

      case "status":
        toggleProfessional(id, button);
        break;
    }
  });

  // Botones para cerrar ventanas.
  document.querySelectorAll("[data-close]").forEach((button) => {
    button.addEventListener("click", () => {
      const dialog = document.getElementById(button.dataset.close);

      if (dialog) closeDialog(dialog);
    });
  });

  // Impedir el cierre con Escape durante una operación.
  document.querySelectorAll(".admin-dialog").forEach((dialog) => {
    dialog.addEventListener("cancel", (event) => {
      if (busy) {
        event.preventDefault();
      }
    });
  });

  // Limpiar contraseñas al cerrar la ventana.
  accountDialog.addEventListener("close", () => {
    if (!accountDialog.open) {
      $("#create-account-form").reset();

      $("#password-form").reset();

      $("#password-form").hidden = true;

      showError("#account-error");
    }
  });

  // =========================================
  // INICIALIZAR MÓDULO
  // =========================================

  async function initialize() {
    try {
      await requireAdmin();

      await loadData();

      $("#new-professional").disabled = false;

      $("#refresh-button").disabled = false;
    } catch (error) {
      list.innerHTML = `
                <p class="empty">
                    No se pudo cargar el listado de profesionales.
                </p>
            `;

      notify(error.message);
    }
  }

  initialize();
})();
