(() => {
  const { $, api, notify, requireAdmin, escapeHTML, getRows } = window.Admin;

  const form = $("#service-form");

  const tbody = $("#services-body");

  let services = [];

  let categories = [];

  function updateOccupation() {
    const duration = Number($("#duration").value);
    const preparation = Number($("#preparation").value);

    const total = Math.max(0, duration) + Math.max(0, preparation);

    $("#total-occupation").textContent = `${total} minutos`;
  }
  function renderCategories() {
    const select = $("#category");

    select.innerHTML =
      `
            <option value="">
                Seleccioná una categoría
            </option>
        ` +
      categories
        .map(
          (category) => `

            <option value="${Number(category.id_categoria)}">

                ${escapeHTML(category.nombre)}

            </option>

        `,
        )
        .join("");
  }

  function renderServices() {
    $("#total-services").textContent = services.length;

    $("#active-services").textContent = services.filter(
      (item) => Number(item.activo) === 1,
    ).length;

    $("#total-categories").textContent = categories.length;

    if (!services.length) {
      tbody.innerHTML = `
                <tr>
                    <td colspan="5" class="empty">
                        Todavía no hay servicios registrados.
                    </td>
                </tr>
            `;

      return;
    }

    tbody.innerHTML = services
      .map((service) => {
        const category = categories.find(
          (item) => Number(item.id_categoria) === Number(service.id_categoria),
        );

        const active = Number(service.activo) === 1;

        return `
                <tr>

                    <td>
                        <div class="service-name">
                            ${escapeHTML(service.nombre)}
                        </div>

                        <div class="service-description">
                            ${escapeHTML(
                              service.descripcion ||
                                category?.nombre ||
                                "Sin descripción",
                            )}
                        </div>
                    </td>

                    <td>
                        ${
                          service.precio === null
                            ? "—"
                            : escapeHTML(service.precio)
                        }
                    </td>

                    <td>
                      <div class="service-time-details">

                      <span>
                        Atención:
                        <strong>
                          ${Number(service.duracion_minutos)} min
                        </strong>
                      </span>

                      <span>
                        Preparación:
                          <strong>
                            ${Number(service.tiempo_preparacion_minutos ?? 0)} min
                          </strong>
                      </span>

                      <span class="service-time-total">
                        Total:
                          ${
                            Number(service.duracion_minutos) +
                            Number(service.tiempo_preparacion_minutos ?? 0)
                          } min
                      </span>

                      </div>
                    </td>

                    <td>
                        <span class="pill ${active ? "" : "off"}">
                            ${active ? "Activo" : "Inactivo"}
                        </span>
                    </td>

                    <td>
                        <div class="row-actions">

                            <button
                                class="icon-btn"
                                data-action="edit"
                                data-id="${Number(service.id_servicios)}"
                                type="button">
                                Editar
                            </button>

                            <button
                                class="icon-btn ${active ? "delete" : ""}"
                                data-action="toggle"
                                data-id="${Number(service.id_servicios)}"
                                type="button">
                                ${active ? "Desactivar" : "Activar"}
                            </button>

                        </div>
                    </td>

                </tr>
            `;
      })
      .join("");
  }

  async function loadData() {
    tbody.innerHTML = `
            <tr>
                <td colspan="5" class="empty">
                    Cargando servicios...
                </td>
            </tr>
        `;

    const [serviceResult, categoryResult] = await Promise.all([
      api("/servicios"),

      api("/categorias"),
    ]);

    services = getRows(serviceResult);

    categories = getRows(categoryResult);

    renderCategories();

    renderServices();
  }

  function resetForm() {
    form.reset();

    $("#service-id").value = "";

    $("#form-title").textContent = "Agregar servicio";

    $("#save-button").textContent = "Guardar servicio";

    $("#cancel-edit").hidden = true;

    $("#active").value = "1";
    $("#preparation").value = "0";

    updateOccupation();
  }

  function startEdit(id) {
    const service = services.find((item) => Number(item.id_servicios) === id);

    if (!service) return;

    $("#service-id").value = service.id_servicios;

    $("#name").value = service.nombre || "";

    $("#category").value = String(service.id_categoria);

    $("#description").value = service.descripcion || "";

    $("#price").value = service.precio ?? "";

    $("#duration").value = service.duracion_minutos ?? "";

    $("#preparation").value = service.tiempo_preparacion_minutos ?? 0;

    updateOccupation();

    $("#active").value = String(Number(service.activo));

    $("#form-title").textContent = "Editar servicio";

    $("#save-button").textContent = "Guardar cambios";

    $("#cancel-edit").hidden = false;

    form.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }

  async function saveService(event) {
    event.preventDefault();

    const id = $("#service-id").value;

    const priceText = $("#price").value.trim();

    const payload = {
      id_categoria: Number($("#category").value),

      nombre: $("#name").value.trim(),

      descripcion: $("#description").value.trim() || null,

      precio: priceText === "" ? null : Number(priceText),

      duracion_minutos: Number($("#duration").value),

      tiempo_preparacion_minutos: Number($("#preparation").value),

      activo: Number($("#active").value),
    };

    if (
      !Number.isInteger(payload.tiempo_preparacion_minutos) ||
      payload.tiempo_preparacion_minutos < 0 ||
      payload.tiempo_preparacion_minutos > 120
    ) {
      notify("La preparación debe ser un número entero entre 0 y 120 minutos.");

      return;
    }

    const button = $("#save-button");

    button.disabled = true;

    try {
      await api(id ? `/servicios/${id}` : "/servicios", {
        method: id ? "PUT" : "POST",

        body: JSON.stringify(payload),
      });

      resetForm();

      notify(
        id
          ? "Servicio actualizado correctamente."
          : "Servicio creado correctamente.",
      );

      await loadData();
    } catch (error) {
      notify(error.message);
    } finally {
      button.disabled = false;
    }
  }

  // Activación y desactivación lógica.
  async function toggleService(id, button) {
    const service = services.find((item) => Number(item.id_servicios) === id);

    if (!service) return;

    const active = Number(service.activo) === 1;

    const newStatus = active ? 0 : 1;

    const action = active ? "desactivar" : "activar";

    if (!window.confirm(`¿Deseás ${action} "${service.nombre}"?`)) {
      return;
    }

    button.disabled = true;

    try {
      await api(`/servicios/${id}`, {
        method: "PATCH",

        body: JSON.stringify({
          activo: newStatus,
        }),
      });

      notify(active ? "Servicio desactivado." : "Servicio activado.");

      await loadData();
    } catch (error) {
      notify(error.message);
    } finally {
      button.disabled = false;
    }
  }

  async function initialize() {
    try {
      await requireAdmin();

      await loadData();
    } catch (error) {
      notify(error.message);
    }
  }

  form.addEventListener("submit", saveService);

  $("#duration").addEventListener("input", updateOccupation);

  $("#preparation").addEventListener("input", updateOccupation);

  updateOccupation();

  $("#cancel-edit").addEventListener("click", resetForm);

  $("#refresh-button").addEventListener("click", () => {
    loadData().catch((error) => notify(error.message));
  });

  tbody.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-action]");

    if (!button) return;

    const id = Number(button.dataset.id);

    if (button.dataset.action === "edit") {
      startEdit(id);
    }

    if (button.dataset.action === "toggle") {
      toggleService(id, button);
    }
  });

  initialize();
})();
