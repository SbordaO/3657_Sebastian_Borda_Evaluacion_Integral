(() => {
  const API = window.YASNAILS_API;

  const $ = (selector) => document.querySelector(selector);

  const authPanel = $("#auth-panel");
  const sessionPanel = $("#session-panel");

  const loginForm = $("#login-form");
  const registerForm = $("#register-form");

  const message = $("#account-message");

  // ==========================================
  // MENSAJES AL USUARIO
  // ==========================================

  function showMessage(text, isError = false) {
    message.textContent = text;

    message.style.color = isError ? "#a33d4d" : "#805061";
  }

  // ==========================================
  // ALTERNAR ENTRE LOGIN Y REGISTRO
  // ==========================================

  function setMode(mode) {
    const loginMode = mode === "login";

    loginForm.hidden = !loginMode;
    registerForm.hidden = loginMode;

    $("#show-login").classList.toggle("is-active", loginMode);

    $("#show-register").classList.toggle("is-active", !loginMode);

    showMessage("");
  }

  // ==========================================
  // COMUNICACIÓN CON LA API
  // ==========================================

  async function request(path, options = {}) {
    const response = await fetch(`${API}${path}`, {
      ...options,

      credentials: "same-origin",

      headers: {
        "Content-Type": "application/json",
        ...(options.headers || {}),
      },
    });

    const result = await response.json().catch(() => ({}));

    if (!response.ok || result.success === false) {
      const details = result.errors
        ? Object.values(result.errors).join(" ")
        : "";

      throw new Error(
        [result.message || `Error HTTP ${response.status}`, details]
          .filter(Boolean)
          .join(" "),
      );
    }

    return result;
  }

  // ==========================================
  // REDIRECCIÓN DESPUÉS DE AUTENTICARSE
  // ==========================================

  function redirectAfterAuthentication(user) {
    const redirectPath = new URLSearchParams(location.search).get("redirect");

    // Administrador.
    if (user.role === "admin") {
      window.location.replace("./admin/dashboard.html");

      return true;
    }
    // Profesional.

    if (user.role === "profesional") {
      window.location.replace("./profesional/dashboard.html");

      return true;
    }

    // Cliente que viene desde el calendario.
    if (user.role === "cliente" && redirectPath) {
      try {
        const calendarUrl = new URL("./reservar.html", location.href);

        const target = new URL(redirectPath, location.href);

        // Solo permitimos regresar al calendario
        // del propio sitio web.
        const validRedirect =
          target.origin === calendarUrl.origin &&
          target.pathname === calendarUrl.pathname;

        if (validRedirect) {
          window.location.replace(target.href);

          return true;
        }
      } catch (error) {
        console.warn("Redirección inválida.");
      }
    }

    if (user.role === "cliente") {
      window.location.replace("./perfil.html");

      return true;
    }
    return false;
  }

  // ==========================================
  // INTERFAZ SEGÚN EL ROL
  // ==========================================

  function showSession(user) {
    authPanel.hidden = true;
    sessionPanel.hidden = false;

    $("#session-greeting").textContent =
      `Hola, ${user.name || user.nombre || "bienvenida"}.`;

    if (user.role === "admin") {
      $("#session-description").textContent =
        "Tu cuenta administrativa está activa.";

      $("#session-action").textContent = "Ir al panel administrativo";

      $("#session-action").href = "./admin/dashboard.html";
    } else if (user.role === "profesional") {
      $("#session-description").textContent =
        "Tu cuenta profesional está activa. Podés consultar tu agenda de trabajo.";

      $("#session-action").textContent = "Ir a mi agenda";

      $("#session-action").href = "./profesional/dashboard.html";
    } else {
      $("#session-description").textContent =
        "Tu cuenta está activa. Ya podés consultar los horarios disponibles y solicitar tus turnos.";

      $("#session-action").textContent = "Reservar un turno";

      $("#session-action").href = "./reservar.html";
    }
  }

  // ==========================================
  // CAMBIAR PESTAÑAS
  // ==========================================

  $("#show-login").addEventListener("click", () => {
    setMode("login");
  });

  $("#show-register").addEventListener("click", () => {
    setMode("register");
  });

  // ==========================================
  // INICIAR SESIÓN
  // ==========================================

  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const button = $("#login-button");

    button.disabled = true;
    button.textContent = "Ingresando...";

    showMessage("");

    try {
      const result = await request("/auth/login", {
        method: "POST",

        body: JSON.stringify({
          email: $("#login-email").value.trim(),

          password: $("#login-password").value,
        }),
      });

      if (!result.user) {
        throw new Error("No se recibieron los datos del usuario.");
      }

      if (redirectAfterAuthentication(result.user)) {
        return;
      }

      showSession(result.user);

      loginForm.reset();

      showMessage("Iniciaste sesión correctamente.");
    } catch (error) {
      showMessage(error.message || "No se pudo iniciar sesión.", true);
    } finally {
      button.disabled = false;
      button.textContent = "Ingresar";
    }
  });

  // ==========================================
  // REGISTRO DE CLIENTES
  // ==========================================

  registerForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const password = $("#register-password").value;

    const confirmation = $("#register-confirm").value;

    if (password !== confirmation) {
      showMessage("Las contraseñas no coinciden.", true);

      return;
    }

    const button = $("#register-button");

    button.disabled = true;
    button.textContent = "Creando cuenta...";

    showMessage("");

    try {
      const result = await request("/auth/register", {
        method: "POST",

        body: JSON.stringify({
          nombres: $("#register-nombres").value.trim(),

          apellidos: $("#register-apellidos").value.trim(),

          telefono: $("#register-telefono").value.trim(),

          email: $("#register-email").value.trim(),

          password: password,
        }),
      });

      if (!result.user) {
        throw new Error("No se recibieron los datos del usuario registrado.");
      }

      registerForm.reset();

      // Si viene del calendario, recupera su turno.
      if (redirectAfterAuthentication(result.user)) {
        return;
      }

      showSession(result.user);

      showMessage("Tu cuenta fue creada correctamente.");
    } catch (error) {
      showMessage(error.message || "No se pudo crear la cuenta.", true);
    } finally {
      button.disabled = false;
      button.textContent = "Crear mi cuenta";
    }
  });

  // ==========================================
  // CERRAR SESIÓN
  // ==========================================

  $("#logout-button").addEventListener("click", async () => {
    const button = $("#logout-button");

    button.disabled = true;

    try {
      await request("/auth/logout", {
        method: "POST",

        body: "{}",
      });

      sessionPanel.hidden = true;
      authPanel.hidden = false;

      loginForm.reset();
      registerForm.reset();

      setMode("login");

      showMessage("Cerraste sesión correctamente.");
    } catch (error) {
      showMessage(error.message || "No se pudo cerrar la sesión.", true);
    } finally {
      button.disabled = false;
    }
  });

  // ==========================================
  // COMPROBAR SESIÓN EXISTENTE
  // ==========================================

  async function initialize() {
    try {
      const result = await request("/auth/me");

      if (!result.user) {
        throw new Error("No existe una sesión activa.");
      }

      showSession(result.user);
    } catch (error) {
      sessionPanel.hidden = true;
      authPanel.hidden = false;

      setMode("login");
    }
  }

  initialize();
})();
