(() => {
  const { $, api, notify, requireAdmin, escapeHTML, getRows } = window.Admin;

  const form = $("#category-form");

  const tbody = $("#categories-body");

  let categories = [];

  let services = [];

  // Obtener cantidad de servicios asociados.
  function countServices(categoryId) {
    return services.filter(
      (service) => Number(service.id_categoria) === Number(categoryId),
    ).length;
  }

  // Actualizar estadísticas.
  function renderStats() {
    const used = categories.filter(
      (category) => countServices(category.id_categoria) > 0,
    ).length;

    $("#total-categories").textContent = categories.length;

    $("#used-categories").textContent = used;

    $("#empty-categories").textContent = categories.length - used;
  }

  // Mostrar categorías en la tabla.
  function renderCategories() {
    const search = $("#filter-search").value.trim().toLowerCase();

    const filtered = categories.filter((category) => {
      const searchable = [category.nombre, category.descripcion || ""]
        .join(" ")
        .toLowerCase();

      return searchable.includes(search);
    });

    if (!filtered.length) {
      tbody.innerHTML = `
                <tr>
                    <td colspan="4" class="empty">
                        No se encontraron categorías.
                    </td>
                </tr>
            `;

      return;
    }

    tbody.innerHTML = filtered
      .map((category) => {
        const id = Number(category.id_categoria);

        const totalServices = countServices(id);

        return `

                <tr>

                    <td>#${id}</td>

                    <td>

                        <div class="service-name">

                            ${escapeHTML(category.nombre)}

                        </div>

                        <div class="service-description">

                            ${escapeHTML(
                              category.descripcion || "Sin descripción",
                            )}

                        </div>

                    </td>

                    <td>

                        <span class="category-count">

                            ${totalServices}

                        </span>

                    </td>

                    <td>

                        <div class="row-actions">

                            <button
                                class="icon-btn"
                                data-action="edit"
                                data-id="${id}"
                                type="button">

                                Editar

                            </button>

                            <button
                                class="icon-btn delete"
                                data-action="delete"
                                data-id="${id}"
                                type="button"

                                ${totalServices > 0 ? "disabled" : ""}

                                title="${
                                  totalServices > 0
                                    ? "Tiene servicios asociados"
                                    : "Eliminar categoría"
                                }">

                                Eliminar

                            </button>

                        </div>

                    </td>

                </tr>

            `;
      })
      .join("");
  }

  // Consultar información desde la API.
  async function loadData() {
    const [categoryResult, serviceResult] = await Promise.all([
      api("/categorias"),

      api("/servicios"),
    ]);

    categories = getRows(categoryResult);

    services = getRows(serviceResult);

    categories.sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));

    renderStats();

    renderCategories();
  }

  // Restablecer formulario.
  function resetForm() {
    form.reset();

    $("#category-id").value = "";

    $("#description").value = "";

    $("#form-title").textContent = "Agregar categoría";

    $("#save-button").textContent = "Guardar categoría";

    $("#cancel-edit").hidden = true;
  }

  // Cargar datos para editar.
  function startEdit(id) {
    const category = categories.find(
      (item) => Number(item.id_categoria) === id,
    );

    if (!category) return;

    $("#category-id").value = category.id_categoria;

    $("#name").value = category.nombre || "";

    $("#description").value = category.descripcion || "";

    $("#form-title").textContent = "Editar categoría";

    $("#save-button").textContent = "Guardar cambios";

    $("#cancel-edit").hidden = false;

    form.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });

    $("#name").focus();
  }

  // Crear o actualizar categoría.
  async function saveCategory(event) {
    event.preventDefault();

    const id = $("#category-id").value;

    const name = $("#name").value.trim();

    const description = $("#description").value.trim();

    if (!name) {
      notify("Ingresá el nombre de la categoría.");

      return;
    }

    // Validación de nombres duplicados.
    const duplicate = categories.some(
      (category) =>
        category.nombre.trim().toLowerCase() === name.toLowerCase() &&
        Number(category.id_categoria) !== Number(id),
    );

    if (duplicate) {
      notify("Ya existe una categoría con ese nombre.");

      return;
    }

    const payload = {
      nombre: name,

      descripcion: description || null,
    };

    const button = $("#save-button");

    button.disabled = true;

    try {
      await api(
        id ? `/categorias/${id}` : "/categorias",

        {
          method: id ? "PUT" : "POST",

          body: JSON.stringify(payload),
        },
      );

      notify(
        id
          ? "Categoría actualizada correctamente."
          : "Categoría creada correctamente.",
      );

      resetForm();

      try {
        await loadData();
      } catch (error) {
        notify("Categoría guardada. Actualizá la página para ver los cambios.");
      }
    } catch (error) {
      notify(error.message);
    } finally {
      button.disabled = false;
    }
  }

  // Eliminar categoría.
  async function deleteCategory(id, button) {
    const category = categories.find(
      (item) => Number(item.id_categoria) === id,
    );

    if (!category) return;

    if (countServices(id) > 0) {
      notify("No se puede eliminar una categoría con servicios asociados.");

      return;
    }

    const confirmed = window.confirm(
      `¿Deseás eliminar la categoría "${category.nombre}"?`,
    );

    if (!confirmed) return;

    button.disabled = true;

    try {
      await api(`/categorias/${id}`, {
        method: "DELETE",
      });

      if (Number($("#category-id").value) === id) {
        resetForm();
      }

      notify("Categoría eliminada correctamente.");

      try {
        await loadData();
      } catch (error) {
        notify("Categoría eliminada. Actualizá la página.");
      }
    } catch (error) {
      notify(error.message);
    } finally {
      button.disabled = false;
    }
  }

  // Eventos del formulario.
  form.addEventListener("submit", saveCategory);

  $("#cancel-edit").addEventListener("click", resetForm);

  $("#filter-search").addEventListener("input", renderCategories);

  $("#refresh-button").addEventListener("click", () => {
    loadData().catch((error) => notify(error.message));
  });

  // Eventos de la tabla.
  tbody.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-action]");

    if (!button || button.disabled) return;

    const id = Number(button.dataset.id);

    if (button.dataset.action === "edit") {
      startEdit(id);
    }

    if (button.dataset.action === "delete") {
      deleteCategory(id, button);
    }
  });

  // Inicializar módulo.
  async function initialize() {
    try {
      await requireAdmin();

      resetForm();

      await loadData();
    } catch (error) {
      notify(error.message);
    }
  }

  initialize();
})();
