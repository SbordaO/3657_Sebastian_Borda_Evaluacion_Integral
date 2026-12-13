
(() => {
    const API = window.YASNAILS_API;

    const $ = (selector) => document.querySelector(selector);

    const serviceSelect = $('#service-select');
    const dateInput = $('#booking-date');
    const results = $('#availability-results');
    const summary = $('#booking-summary');
    const confirmButton = $('#confirm-booking');
    const message = $('#booking-message');

    let currentUser = null;
    let selectedSlot = null;
    let services = [];

    const returnParams = new URLSearchParams(location.search);


    // La actividad comercial se maneja con hora argentina.
    function todayInArgentina() {
        const parts = new Intl.DateTimeFormat('en-CA', {
            timeZone: 'America/Argentina/Buenos_Aires',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit'
        }).formatToParts(new Date());

        const values = Object.fromEntries(
            parts.map(part => [part.type, part.value])
        );

        return `${values.year}-${values.month}-${values.day}`;
    }


    function showMessage(text, type = '') {
        message.textContent = text;
        message.className = `booking-message ${type}`;
    }


    async function api(path, options = {}) {
        const headers = {
            Accept: 'application/json',
            ...(options.body ? {
                'Content-Type': 'application/json'
            } : {}),
            ...(options.headers || {})
        };

        const response = await fetch(`${API}${path}`, {
            ...options,
            credentials: 'same-origin',
            headers
        });

        const result = await response.json().catch(() => ({}));

        if (!response.ok || result.success === false) {
            throw new Error(
                result.message || `Error HTTP ${response.status}`
            );
        }

        return result;
    }


    function selectedService() {
        return services.find(
            service => Number(service.id_servicios) ===
                Number(serviceSelect.value)
        );
    }


    function formatPrice(value) {
        if (value === null || value === undefined) {
            return 'A consultar';
        }

        return new Intl.NumberFormat('es-AR', {
            style: 'currency',
            currency: 'ARS',
            maximumFractionDigits: 2
        }).format(Number(value));
    }


    function formatDate(value) {
        // Interpretamos la fecha como fecha comercial argentina.
        const date = new Date(`${value}T12:00:00-03:00`);

        return new Intl.DateTimeFormat('es-AR', {
            dateStyle: 'long',
            timeZone: 'America/Argentina/Buenos_Aires'
        }).format(date);
    }


    async function checkSession() {
        try {
            const result = await api('/auth/me');
            currentUser = result.user;
        } catch {
            currentUser = null;
        }
    }


    async function loadServices() {
        const result = await api('/servicios');

        services = Array.isArray(result.data)
            ? result.data.filter(
                item => Number(item.activo) === 1
            )
            : [];

        serviceSelect.replaceChildren();

        if (!services.length) {
            serviceSelect.add(
                new Option('No hay servicios disponibles', '')
            );

            serviceSelect.disabled = true;
            showMessage('No hay servicios publicados actualmente.', 'is-error');
            return;
        }

        serviceSelect.add(
            new Option('Seleccioná un servicio', '')
        );

        services.forEach(service => {
            const label =
                `${service.nombre} · ${service.duracion_minutos} min`;

            serviceSelect.add(
                new Option(label, service.id_servicios)
            );
        });

        const requestedService = returnParams.get('servicio');

        if (
            requestedService
            && services.some(
                service => Number(service.id_servicios) === Number(requestedService)
            )
        ) {
            serviceSelect.value = requestedService;
        } else {
            serviceSelect.value = String(services[0].id_servicios);
        }
    }


    function selectSlot(slot, professional, button) {

        selectedSlot = {
            professionalId: Number(professional.id_profesional),
            professionalName: professional.nombre,
            start: slot.inicio,
            end: slot.fin
        };

        document.querySelectorAll('.booking-slot').forEach(item => {
            item.classList.remove('is-selected');
            item.setAttribute('aria-pressed', 'false');
        });

        button.classList.add('is-selected');
        button.setAttribute('aria-pressed', 'true');

        const service = selectedService();

        $('#summary-service').textContent = service.nombre;

        $('#summary-professional').textContent =
            professional.nombre;

        $('#summary-date').textContent =
            formatDate(dateInput.value);

        $('#summary-time').textContent =
            `${slot.inicio} a ${slot.fin}`;

        $('#summary-price').textContent =
            formatPrice(service.precio);

        summary.hidden = false;

        summary.scrollIntoView({
            behavior: 'smooth',
            block: 'center'
        });

        showMessage('');
    }


    function renderAvailability(professionals) {
        results.replaceChildren();

        const available = professionals.filter(
            professional => professional.slots?.length > 0
        );

        if (!available.length) {

            const empty = document.createElement('p');
            empty.className = 'booking-empty';

            empty.textContent =
                'No encontramos horarios disponibles para esta fecha. Puede que todavía falten configurar las jornadas de las profesionales o que sus turnos estén ocupados.';

            results.appendChild(empty);
            return;
        }

        available.forEach(professional => {

            const card = document.createElement('article');
            card.className = 'booking-professional';

            const heading = document.createElement('h3');
            heading.textContent = professional.nombre;

            const specialty = document.createElement('p');
            specialty.textContent =
                professional.especialidad || 'Profesional Yas Nails';

            const slotsContainer = document.createElement('div');
            slotsContainer.className = 'booking-slots';

            professional.slots.forEach(slot => {

                const button = document.createElement('button');

                button.type = 'button';
                button.className = 'booking-slot';

                button.textContent =
                    `${slot.inicio} – ${slot.fin}`;

                button.setAttribute('aria-pressed', 'false');

                button.dataset.professional =
                    professional.id_profesional;

                button.dataset.start = slot.inicio;

                button.addEventListener('click', () => {
                    selectSlot(slot, professional, button);
                });

                slotsContainer.appendChild(button);
            });

            card.append(heading, specialty, slotsContainer);

            results.appendChild(card);
        });

        // Recuperamos el horario elegido antes de iniciar sesión.
        const requestedProfessional =
            returnParams.get('profesional');

        const requestedTime =
            returnParams.get('hora');

        if (requestedProfessional && requestedTime) {

            const button = Array.from(
                results.querySelectorAll('.booking-slot')
            ).find(item =>
                item.dataset.professional === requestedProfessional
                && item.dataset.start === requestedTime
            );

            if (button) {
                button.click();
            } else {
                showMessage(
                    'El horario que habías seleccionado ya no está disponible. Elegí otro.',
                    'is-error'
                );
            }
        }
    }


    async function loadAvailability() {

        selectedSlot = null;
        summary.hidden = true;

        if (!serviceSelect.value || !dateInput.value) {
            results.replaceChildren();
            return;
        }

        results.setAttribute('aria-busy', 'true');

        const loading = document.createElement('p');
        loading.className = 'booking-empty';
        loading.textContent = 'Buscando horarios disponibles...';

        results.replaceChildren(loading);

        try {

            const query = new URLSearchParams({
                fecha: dateInput.value,
                id_servicio: serviceSelect.value
            });

            const result = await api(
                `/reservas/disponibilidad?${query.toString()}`
            );

            renderAvailability(
                result.data.profesionales || []
            );

        } catch (error) {

            results.replaceChildren();

            const errorText = document.createElement('p');
            errorText.className = 'booking-empty';
            errorText.textContent = error.message;

            results.appendChild(errorText);

        } finally {
            results.setAttribute('aria-busy', 'false');
        }
    }


    function goToLogin() {

        const bookingUrl = new URL(
            './reservar.html',
            location.href
        );

        bookingUrl.searchParams.set(
            'servicio',
            serviceSelect.value
        );

        bookingUrl.searchParams.set(
            'fecha',
            dateInput.value
        );

        bookingUrl.searchParams.set(
            'profesional',
            selectedSlot.professionalId
        );

        bookingUrl.searchParams.set(
            'hora',
            selectedSlot.start
        );

        const accountUrl = new URL(
            './cuenta.html',
            location.href
        );

        accountUrl.searchParams.set(
            'redirect',
            bookingUrl.pathname + bookingUrl.search
        );

        location.href = accountUrl.href;
    }


    async function confirmBooking() {

        if (!selectedSlot) {
            showMessage(
                'Primero seleccioná un horario.',
                'is-error'
            );

            return;
        }

        // Los visitantes pueden consultar, pero no reservar.
        if (!currentUser) {
            goToLogin();
            return;
        }

        if (currentUser.role !== 'cliente') {
            showMessage(
                'Para solicitar un turno necesitás ingresar con una cuenta de cliente.',
                'is-error'
            );

            return;
        }

        confirmButton.disabled = true;
        confirmButton.textContent = 'Registrando solicitud...';

        try {

            const result = await api('/reservas', {
                method: 'POST',

                body: JSON.stringify({
                    id_servicio: Number(serviceSelect.value),

                    id_profesional: selectedSlot.professionalId,

                    inicio:
                        `${dateInput.value} ${selectedSlot.start}:00`,

                    observaciones: $('#booking-notes').value.trim()
                })
            });

            summary.hidden = true;

            selectedSlot = null;

            $('#booking-notes').value = '';

            showMessage(
                `¡Listo! Tu solicitud quedó registrada con el número ${result.data.id_reserva}. Estado: pendiente de confirmación.`,
                'is-success'
            );

            await loadAvailability();

        } catch (error) {

            showMessage(
                error.message || 'No se pudo registrar la solicitud.',
                'is-error'
            );

            // Si el horario se ocupó entre la consulta y
            // la confirmación, actualizamos la disponibilidad.
            await loadAvailability();

        } finally {

            confirmButton.disabled = false;
            confirmButton.textContent = 'Solicitar turno';
        }
    }


    async function initialize() {

        if (!API) {
            showMessage('No se encontró la configuración de la API.', 'is-error');
            return;
        }

        const today = todayInArgentina();

        dateInput.min = today;

        const requestedDate = returnParams.get('fecha');

        dateInput.value =
            requestedDate && requestedDate >= today
                ? requestedDate
                : today;

        confirmButton.addEventListener(
            'click',
            confirmBooking
        );

        serviceSelect.addEventListener(
            'change',
            loadAvailability
        );

        dateInput.addEventListener(
            'change',
            loadAvailability
        );

        try {
            await checkSession();
            await loadServices();

            if (services.length) {
                await loadAvailability();
            }

        } catch (error) {

            showMessage(
                error.message || 'No se pudo iniciar el calendario.',
                'is-error'
            );
        }
    }


    initialize();

})();
