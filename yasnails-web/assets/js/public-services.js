(() => {
  const container = document.querySelector('#api-services');
  if (!container || !window.YASNAILS_API) return;

  const escapeHTML = (value = '') => String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);

  async function loadServices() {
    try {
      const response = await fetch(`${window.YASNAILS_API}/servicios`);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const result = await response.json();
      const services = Array.isArray(result.data) ? result.data.filter(item => Number(item.activo) === 1) : [];

      if (!services.length) {
        container.innerHTML = '<p class="text-sm text-text-light">Por el momento no hay servicios publicados desde el sistema de administración.</p>';
        return;
      }

      container.innerHTML = services.map(service => `
        <article class="rounded-2xl border border-primary/15 bg-background p-5">
          <div class="flex items-start justify-between gap-3">
            <h3 class="font-serif text-xl">${escapeHTML(service.nombre)}</h3>
            <span class="shrink-0 rounded-full bg-white px-3 py-1 text-xs font-semibold">${Number(service.duracion_minutos)} min</span>
          </div>
          <p class="mt-3 min-h-10 text-sm leading-6 text-text-light">${escapeHTML(service.descripcion || 'Consultanos para conocer más detalles.')}</p>
          <p class="mt-4 text-sm font-semibold">Precio registrado: ${service.precio === null ? 'A consultar' : escapeHTML(service.precio)}</p>
        </article>
      `).join('');
    } catch (error) {
      console.error('No se pudo cargar el catálogo de la API:', error);
      container.innerHTML = '<p class="text-sm text-text-light">No se pudo consultar el catálogo dinámico. Podés contactarnos por WhatsApp para conocer los servicios disponibles.</p>';
    }
  }

  loadServices();
})();
