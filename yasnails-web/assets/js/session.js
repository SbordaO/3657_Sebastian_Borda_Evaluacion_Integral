(() => {
  const API = window.YASNAILS_API;

  const elements = {
    name: document.querySelector("#account-name"),
    status: document.querySelector("#account-status"),
    login: document.querySelector("#account-login"),
    profile: document.querySelector("#account-profile"),
    admin: document.querySelector("#account-admin"),
    logout: document.querySelector("#account-logout"),
  };

  if (!API || Object.values(elements).some((el) => !el)) {
    return;
  }

  function showGuest() {
    elements.name.textContent = "Mi cuenta";
    elements.status.textContent = "Accedé a tu cuenta de Yas Nails.";

    elements.login.hidden = false;
    elements.profile.hidden = true;
    elements.admin.hidden = true;
    elements.logout.hidden = true;
  }

  function showUser(user) {
    const roles = {
      admin: "administrador",
      cliente: "cliente",
      profesional: "profesional",
    };

    elements.name.textContent = user.name || "Mi cuenta";

    elements.status.textContent = `Sesión iniciada como ${roles[user.role] || "usuario"}.`;

    elements.login.hidden = true;
    elements.profile.hidden = false;

    if (user.role === "cliente") {
      elements.profile.href = "./perfil.html";

      elements.profile.textContent = "Mi perfil";
    } else if (user.role === "profesional") {
      elements.profile.href = "./profesional/dashboard.html";

      elements.profile.textContent = "Mi agenda";
    } else {
      elements.profile.href = "./cuenta.html";

      elements.profile.textContent = "Mi cuenta";
    }
    elements.admin.hidden = user.role !== "admin";
    elements.logout.hidden = false;
  }

  async function checkSession() {
    try {
      const response = await fetch(`${API}/auth/me`, {
        method: "GET",
        credentials: "same-origin",
        headers: {
          Accept: "application/json",
        },
      });

      if (!response.ok) {
        showGuest();
        return;
      }

      const result = await response.json();

      if (result.success && result.user) {
        showUser(result.user);
      } else {
        showGuest();
      }
    } catch (error) {
      console.error("Error comprobando sesión:", error);
      showGuest();
    }
  }

  elements.logout.addEventListener("click", async () => {
    elements.logout.disabled = true;
    elements.logout.textContent = "Cerrando sesión...";

    try {
      const response = await fetch(`${API}/auth/logout`, {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
        },
        body: "{}",
      });

      if (!response.ok) {
        throw new Error("No se pudo cerrar la sesión.");
      }

      showGuest();

      document.querySelector("#account-menu")?.removeAttribute("open");
    } catch (error) {
      elements.status.textContent = error.message;
    } finally {
      elements.logout.disabled = false;
      elements.logout.textContent = "Cerrar sesión";
    }
  });

  showGuest();
  checkSession();
})();
