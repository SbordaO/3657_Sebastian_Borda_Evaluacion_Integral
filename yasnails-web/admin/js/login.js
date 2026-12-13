(() => {

    const form = document.querySelector('#login-form');

    const errorBox = document.querySelector('#login-error');

    const submitButton = document.querySelector('#submit-button');


    form.addEventListener('submit', async (event) => {

        event.preventDefault();

        errorBox.classList.remove('show');

        submitButton.disabled = true;

        submitButton.textContent = 'Verificando...';


        try {

            const response = await fetch(
                `${window.YASNAILS_API}/auth/login`,
                {
                    method: 'POST',

                    credentials: 'same-origin',

                    headers: {
                        'Content-Type': 'application/json'
                    },

                    body: JSON.stringify({
                        email: form.email.value.trim(),
                        password: form.password.value
                    })
                }
            );


            const result = await response.json().catch(() => ({}));


            if (
                !response.ok
                || !result.success
                || !result.user
            ) {
                throw new Error(
                    result.message || 'No se pudo iniciar sesión.'
                );
            }


            if (result.user.role !== 'admin') {

                throw new Error(
                    'Esta cuenta no tiene permisos de administración.'
                );
            }


            // Eliminamos las claves antiguas.
            // La sesión nueva se gestiona con una cookie HttpOnly.

            localStorage.removeItem('yasnails_admin_token');

            localStorage.removeItem('yasnails_admin_user');


            window.location.replace('./dashboard.html');


        } catch (error) {

            errorBox.textContent =
                error.message || 'No se pudo conectar con la API.';

            errorBox.classList.add('show');


        } finally {

            submitButton.disabled = false;

            submitButton.textContent = 'Ingresar al panel';
        }

    });

})();