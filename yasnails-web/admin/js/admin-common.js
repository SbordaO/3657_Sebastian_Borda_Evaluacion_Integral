(() => {
  const API = window.YASNAILS_API;

  const $ = (selector) => document.querySelector(selector);

  const TIMEZONE = "America/Argentina/Buenos_Aires";

  let toastTimer;

  // Evita interpretar datos de la API como HTML.
  function escapeHTML(value = "") {
    return String(value ?? "").replace(
      /[&<>"']/g,
      (char) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[char],
    );
  }

  // Notificaciones.
  function notify(message) {
    const toast = $("#toast");

    if (!toast) return;

    toast.textContent = message;

    toast.classList.add("show");

    clearTimeout(toastTimer);

    toastTimer = setTimeout(() => {
      toast.classList.remove("show");
    }, 3200);
  }

  // Comunicación con la API.
  async function api(path, options = {}) {
    const response = await fetch(`${API}${path}`, {
      ...options,

      credentials: "same-origin",

      headers: {
        "Content-Type": "application/json",
        ...(options.headers || {}),
      },
    });

    const result = await response.json().catch(() => ({}));

    if (response.status === 401) {
      location.replace("./login.html");

      throw new Error("Tu sesión venció.");
    }

    if (response.status === 403) {
      location.replace("../cuenta.html");

      throw new Error("Acceso no autorizado.");
    }

    if (!response.ok || result.success === false) {
      const details = result.errors
        ? Object.values(result.errors).join(" ")
        : "";

      const error = new Error(
        [result.message || `Error HTTP ${response.status}`, details]
          .filter(Boolean)
          .join(" "),
      );

      error.status = response.status;

      throw error;
    }

    return result;
  }

  // Verificar administrador.
  async function requireAdmin() {
    const result = await api("/auth/me");

    const user = result.user;

    if (!user || user.role !== "admin") {
      location.replace("../cuenta.html");

      throw new Error("Acceso no autorizado.");
    }

    const chip = $("#user-chip");

    if (chip) {
      chip.textContent = user.name || user.email || "Administrador";
    }

    return user;
  }

  // Cerrar sesión.
  async function logout() {
    try {
      await api("/auth/logout", {
        method: "POST",
        body: "{}",
      });

      location.replace("./login.html");
    } catch (error) {
      notify(error.message);
    }
  }

  // Menú lateral reutilizable.
  function renderSidebar() {
    const sidebar = $(".sidebar");

    if (!sidebar) return;

    const currentPage = location.pathname.split("/").pop();

    const links = [
      {
        file: "dashboard.html",
        icon: "⌂",
        name: "Inicio",
      },
      {
        file: "reservas.html",
        icon: "▦",
        name: "Reservas",
      },
      {
        file: "servicios.html",
        icon: "◇",
        name: "Servicios",
      },
      {
        file: "categorias.html",
        icon: "▤",
        name: "Categorías",
      },
      {
        file: "profesionales.html",
        icon: "♙",
        name: "Profesionales",
      },
      {
        file: "horarios.html",
        icon: "◷",
        name: "Horarios y bloqueos",
      },
      {
        file: "clientes.html",
        icon: "♧",
        name: "Clientes",
        pending: true,
      },
    ];

    sidebar.innerHTML = `
            <a class="brand"
               href="../index.html"
               style="text-decoration:none">
                Yas Nails<span> ♡</span>
            </a>

            <p class="sidebar-label">
                Administración
            </p>

            <nav aria-label="Menú administrativo">

                ${links
                  .map((link) => {
                    if (link.pending) {
                      return `
                            <span class="nav-link nav-disabled">
                                <span>${link.icon}</span>
                                ${link.name}
                            </span>
                        `;
                    }

                    return `
                        <a class="nav-link ${
                          currentPage === link.file ? "active" : ""
                        }"
                           href="./${link.file}">
                            <span>${link.icon}</span>
                            ${link.name}
                        </a>
                    `;
                  })
                  .join("")}

                <a class="nav-link"
                   href="../index.html">
                    <span>↗</span>
                    Ver sitio público
                </a>

            </nav>

            <div class="sidebar-bottom">
                Yas Nails · Panel interno
                <br>
                Administración del negocio.
            </div>
        `;
  }

  // Interpretar fechas almacenadas en Argentina.
  function parseDate(value) {
    const normalized = String(value).replace(" ", "T");

    const hasTimezone = /(?:Z|[+-]\d{2}:\d{2})$/i.test(normalized);

    return new Date(hasTimezone ? normalized : `${normalized}-03:00`);
  }

  function formatDate(value) {
    if (!value) return "—";

    const date = parseDate(value);

    if (Number.isNaN(date.getTime())) {
      return "—";
    }

    return new Intl.DateTimeFormat("es-AR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
      timeZone: TIMEZONE,
    }).format(date);
  }

  function today() {
    return new Intl.DateTimeFormat("en-CA", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      timeZone: TIMEZONE,
    }).format(new Date());
  }

  function getRows(result) {
    if (!Array.isArray(result.data)) {
      throw new Error("La API devolvió un formato inesperado.");
    }

    return result.data;
  }

  function statusBadge(status) {
    const states = {
      pendiente: "Pendiente",
      confirmada: "Confirmada",
      completada: "Completada",
      cancelada: "Cancelada",
    };

    const valid = Object.hasOwn(states, status);

    const cssClass = valid ? status : "off";

    return `
            <span class="pill ${cssClass}">
                ${escapeHTML(states[status] || status)}
            </span>
        `;
  }

  renderSidebar();

  $("#logout-button")?.addEventListener("click", logout);

  // Funciones disponibles para los demás módulos.
  window.Admin = Object.freeze({
    $,
    api,
    notify,
    requireAdmin,
    escapeHTML,
    parseDate,
    formatDate,
    today,
    getRows,
    statusBadge,
  });
})();
