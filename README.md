# Yas Nails — Sistema Web de Gestión y Reservas

## Evaluación Integral — Programación Web Básica

| Información académica | Detalle                       |
|---                    |---                            |
| Institución           | ISIL                          |
| Estudiante            | Sebastian Borda Ojeda         |
| Curso                 | Programación Web Básica       |
| NRC                   | 3657                          |
| Periodo               | 2026-20                       |
| Modalidad             | Proyecto individual           |
| Escenario             | B — APIs e interfaz funcional |

## 1. Descripción del proyecto

Yas Nails es una aplicación web orientada a la gestión de servicios de estética, profesionales y reservas de atención.

El proyecto permite centralizar la información del negocio, consultar servicios, gestionar la disponibilidad de las profesionales y facilitar la reserva de citas mediante una interfaz web.

La aplicación integra un frontend desarrollado con tecnologías web y un backend construido en PHP mediante una API REST, organizada bajo el patrón de arquitectura Modelo–Vista–Controlador (MVC).

## 2. Objetivos

- Digitalizar la gestión de servicios y reservas.
- Centralizar la información en una base de datos relacional.
- Implementar una API REST mediante PHP.
- Aplicar la arquitectura MVC.
- Implementar autenticación y autorización mediante roles.
- Validar las operaciones mediante Postman.
- Integrar la interfaz web con el backend y la base de datos.

## 3. Tecnologías utilizadas

| Tecnología        | Aplicación                                |
|---                |---                                        |
| HTML5             | Estructura de las vistas                  |
| CSS3              | Diseño y estilos                          |
| Tailwind CSS      | Diseño de la interfaz                     |
| JavaScript        | Interactividad y consumo de APIs          |
| PHP 8.2           | Desarrollo del backend                    |
| MySQL 8           | Persistencia de información               |
| PDO               | Conexión y consultas a la base de datos   |
| JWT               | Autenticación de usuarios                 |
| Apache / XAMPP    | Entorno de ejecución local                |
| Postman           | Validación de endpoints                   |
| Git y GitHub      | Control de versiones                      |

## 4. Funcionalidades

### Cliente

- Registro e inicio de sesión.
- Consulta de servicios.
- Consulta de disponibilidad.
- Creación de reservas.
- Visualización del perfil.
- Consulta y cancelación de reservas propias.

### Profesional

- Inicio de sesión.
- Dashboard profesional.
- Consulta de agenda personal.
- Filtrado de reservas.
- Confirmación y finalización de turnos.
- Visualización de tiempos de atención y preparación.

### Administrador

- Inicio y cierre de sesión.
- Dashboard administrativo.
- Gestión de categorías y servicios.
- Gestión de profesionales.
- Creación y administración de cuentas profesionales.
- Asignación de servicios.
- Configuración de horarios laborales.
- Gestión de bloqueos de disponibilidad.
- Administración de reservas.
- Configuración de tiempos de preparación.

## 5. Arquitectura del sistema

El proyecto utiliza una arquitectura MVC con separación entre frontend y backend.

- **Modelo:** gestiona la información, las validaciones y las operaciones sobre la base de datos.
- **Vista:** presenta la información y permite la interacción con el usuario mediante HTML, CSS y JavaScript.
- **Controlador:** recibe las solicitudes HTTP, coordina las operaciones del modelo y devuelve las respuestas correspondientes.

El backend incluye componentes adicionales para la conexión con MySQL, el procesamiento de solicitudes, la generación de respuestas JSON y la autenticación.

### Flujo de una operación

Vista → Solicitud HTTP → API REST → Controlador → Modelo → MySQL → Respuesta JSON → Vista.

## 6. Estructura del repositorio

```text
3657_Sebastian_Borda_Evaluacion_Integral/
├── .gitignore
├── README.md
├── yasnails-api/
│   ├── .env.example
│   ├── .htaccess
│   ├── index.php
│   ├── app/
│   │   ├── Controllers/
│   │   ├── Core/
│   │   ├── Middleware/
│   │   └── Models/
│   ├── database/
│   │   ├── yasnails.sql
│   │   ├── auth.sql
│   │   ├── create_admin.php
│   │   ├── demo_data.sql
│   │   └── migrations/
│   ├── evidencias/
│   ├── postman/
│   └── routes/
└── yasnails-web/
    ├── admin/
    ├── assets/
    ├── images/
    ├── profesional/
    ├── index.html
    ├── cuenta.html
    ├── reservar.html
    ├── perfil.html
    ├── output.css
    ├── styles.css
    └── package.json
```

## 7. Requisitos de instalación

- XAMPP con Apache y PHP 8.2 o superior.
- MySQL 8.
- Extensión PDO MySQL habilitada.
- Módulo Apache mod_rewrite habilitado.
- Permitir archivos .htaccess mediante la configuración de Apache.
- MySQL Workbench o una herramienta equivalente.
- Postman para realizar pruebas de la API.
- Git, opcional para clonar el repositorio.
- Node.js y npm, opcionales para recompilar los estilos.

## 8. Instalación y configuración

### 8.1. Descargar el proyecto

Clonar o descargar el repositorio desde GitHub.

Copiar las carpetas `yasnails-api` y `yasnails-web` dentro del directorio:

```text
C:\xampp\htdocs\
```

La estructura resultante debe ser:

```text
C:\xampp\htdocs\yasnails-api
C:\xampp\htdocs\yasnails-web
```

Si se utilizan otras rutas, será necesario adaptar la configuración de conexión del frontend.

### 8.2. Configurar la base de datos

Iniciar Apache y el servidor MySQL.

Para una instalación nueva, ejecutar los siguientes scripts utilizando una cuenta con permisos de creación de tablas y modificación de estructura:

1. `database/yasnails.sql`
2. `database/auth.sql`
3. `database/migrations/001_usuarios.sql`
4. `database/migrations/002_agenda_profesionales.sql`
5. `database/migrations/003_tiempo_preparacion.sql`
6. `database/demo_data.sql`

Los scripts deben ejecutarse en el orden indicado y sobre una instalación nueva.

Los datos de demostración incluyen profesionales ficticias, servicios, asignaciones y horarios laborales.

No ejecutar nuevamente las migraciones sobre una base de datos que ya las tenga aplicadas.

### 8.3. Crear el usuario de conexión

Se recomienda crear un usuario MySQL exclusivo para la aplicación, con permisos limitados a la base de datos `yasnails`.

El usuario de ejecución requiere permisos SELECT, INSERT, UPDATE y DELETE.

La creación de tablas y migraciones debe realizarse mediante una cuenta administrativa de MySQL.

### 8.4. Configurar las variables de entorno

Dentro de `yasnails-api`, copiar `.env.example` y renombrar la copia como `.env`.

Completar las siguientes variables con los valores correspondientes al entorno local:

```dotenv
APP_ENV=local
APP_DEBUG=false

DB_HOST=127.0.0.1
DB_PORT=3306
DB_NAME=yasnails
DB_USER=
DB_PASS=

CORS_ORIGIN=http://localhost

JWT_SECRET=
JWT_TTL=7200
JWT_ISSUER=yasnails-api

ADMIN_EMAIL=
ADMIN_PASSWORD=
ADMIN_NAME=Administrador
```

El puerto debe coincidir con el servidor MySQL utilizado.

La clave JWT debe tener como mínimo 32 caracteres. Se puede generar una clave aleatoria desde CMD mediante:

```cmd
C:\xampp\php\php.exe -r "echo bin2hex(random_bytes(32)), PHP_EOL;"
```

Copiar el resultado en la variable `JWT_SECRET`.

El archivo `.env` contiene información privada y no debe publicarse en GitHub.

### 8.5. Crear el administrador

Completar temporalmente las variables `ADMIN_EMAIL`, `ADMIN_PASSWORD` y `ADMIN_NAME` dentro del archivo `.env`.

La contraseña debe tener entre 10 y 128 caracteres.

Ejecutar desde CMD:

```cmd
cd /d C:\xampp\htdocs\yasnails-api
C:\xampp\php\php.exe database\create_admin.php
```

Una vez creado el administrador, eliminar el valor de `ADMIN_PASSWORD` del archivo `.env`.

Las cuentas profesionales pueden crearse desde el panel administrativo. Los clientes pueden registrarse desde la interfaz pública.

### 8.6. Configurar el frontend

El archivo `yasnails-web/assets/js/api-config.js` contiene la dirección base de la API:

```javascript
window.YASNAILS_API = 'http://localhost/yasnails-api/api';
```

Modificar este valor únicamente si se utiliza otra dirección o puerto.

El proyecto incluye los estilos compilados en `output.css`, por lo que no es necesario instalar Node.js para ejecutar la interfaz.

Si se desea recompilar los estilos:

```cmd
cd /d C:\xampp\htdocs\yasnails-web
npm ci
npm run build
```

## 9. Acceso al sistema

| Componente                    | Dirección local                                           |
|---                            |---                                                        |
| Página principal              | http://localhost/yasnails-web/                            |
| Registro e inicio de sesión   | http://localhost/yasnails-web/cuenta.html                 |
| Calendario de reservas        | http://localhost/yasnails-web/reservar.html               |
| Panel administrativo          | http://localhost/yasnails-web/admin/dashboard.html        |
| Panel profesional             | http://localhost/yasnails-web/profesional/dashboard.html  |
| Estado de la API              | http://localhost/yasnails-api/                            |
| Listado de servicios          | http://localhost/yasnails-api/api/servicios               |

Las vistas internas requieren autenticación y el rol correspondiente.

## 10. Base de datos

La aplicación utiliza una base de datos relacional denominada `yasnails`.

Sus principales tablas son:

- categorias
- servicios
- clientes
- profesionales
- reservas
- pagos
- usuarios
- horarios_profesionales
- bloqueos_profesionales
- servicios_profesionales

También se conserva la tabla `admin_users` como parte de la estructura histórica utilizada para la migración al sistema unificado de usuarios.

Las relaciones se implementan mediante claves primarias y foráneas, garantizando la integridad referencial de la información.

## 11. API REST

URL base:

```text
http://localhost/yasnails-api/api
```

### Autenticación

| Método    | Endpoint          | Descripción                   |
|---        |---                |---                            |
| POST      | /auth/register    | Registrar cliente             |
| POST      | /auth/login       | Iniciar sesión                |
| GET       | /auth/me          | Consultar usuario autenticado |
| POST      | /auth/logout      | Cerrar sesión                 |

### Categorías y servicios

| Método    | Endpoint          | Descripción                                   |
|---        |---                |---                                            |
| GET       | /categorias       | Listar categorías                             |
| GET       | /servicios        | Listar servicios                              |
| GET       | /servicios/{id}   | Consultar servicio                            |
| POST      | /servicios        | Crear servicio                                |
| PUT       | /servicios/{id}   | Actualizar servicio                           |
| PATCH     | /servicios/{id}   | Actualización parcial                         |
| DELETE    | /servicios/{id}   | Eliminar cuando las relaciones lo permitan    |

Las operaciones de modificación requieren permisos administrativos.

### Reservas

| Método    | Endpoint                          | Descripción                           |
|---        |---                                |---                                    |
| GET       | /reservas/disponibilidad          | Consultar disponibilidad              |
| POST      | /reservas                         | Crear reserva                         |
| GET       | /reservas/mis-reservas            | Consultar reservas propias            |
| GET       | /reservas/mi-agenda               | Consultar agenda profesional          |
| POST      | /reservas/cancelar                | Cancelar reserva como cliente         |
| POST      | /reservas/confirmar               | Confirmar como administrador          |
| POST      | /reservas/confirmar-profesional   | Confirmar como profesional            |
| POST      | /reservas/completar               | Completar turno como profesional      |
| POST      | /reservas/gestionar               | Gestionar reserva como administrador  |

### Profesionales y disponibilidad laboral

| Método    | Endpoint                      | Descripción               |
|---        |---                            |---                        |
| GET       | /profesionales/administracion | Listar profesionales      |
| GET       | /profesionales/{id}/servicios | Consultar asignaciones    |
| PUT       | /profesionales/{id}/servicios | Actualizar asignaciones   |
| GET       | /profesionales/{id}/horarios  | Consultar horarios        |
| POST      | /profesionales/{id}/horarios  | Crear horario             |
| PATCH     | /horarios/{id}                | Modificar horario         |
| GET       | /profesionales/{id}/bloqueos  | Consultar bloqueos        |
| POST      | /profesionales/{id}/bloqueos  | Crear bloqueo             |
| PATCH     | /bloqueos/{id}                | Modificar bloqueo         |

## 12. Seguridad

El proyecto incorpora los siguientes mecanismos:

- Autenticación mediante JWT.
- Cookies HttpOnly para gestionar la sesión.
- Validación de roles y permisos desde el backend.
- Almacenamiento de contraseñas mediante password_hash.
- Consultas preparadas mediante PDO.
- Validación de datos de entrada.
- Revocación de sesiones mediante token_version.
- Restricción de acceso a archivos internos mediante Apache.
- Configuración privada mediante variables de entorno.
- Validación de superposiciones de reservas.
- Transacciones para operaciones relacionadas con la disponibilidad.

Las credenciales reales, claves privadas y archivos de configuración sensibles no forman parte del repositorio.

La aplicación está configurada para ejecución académica local. Un despliegue público requiere HTTPS y una revisión adicional de seguridad.

## 13. Pruebas mediante Postman

La colección de pruebas se encuentra en:

```text
yasnails-api/postman/
```

Para utilizarla:

1. Importar la colección en Postman.
2. Configurar la variable base_url.
3. Iniciar sesión con una cuenta local cuando el endpoint lo requiera.
4. Permitir que Postman gestione la cookie de autenticación.
5. Ejecutar las peticiones correspondientes.
6. Verificar el código HTTP y la respuesta JSON.

### Códigos HTTP utilizados

| Código    | Significado                           |
|---        |---                                    |
| 200       | Operación exitosa                     |
| 201       | Registro creado                       |
| 400       | Datos inválidos                       |
| 401       | Usuario no autenticado                |
| 403       | Acceso no autorizado                  |
| 404       | Recurso no encontrado                 |
| 405       | Método no permitido                   |
| 409       | Conflicto de datos o disponibilidad   |
| 500       | Error interno del servidor            |

## 14. Funcionalidad seleccionada para la sustentación

Para la evaluación integral se seleccionó el módulo administrativo de servicios.

La operación de creación de un servicio permite demostrar el recorrido completo de la información:

1. El administrador inicia sesión.
2. Completa el formulario de servicios.
3. JavaScript envía una solicitud POST a la API.
4. El enrutador identifica el controlador correspondiente.
5. ServicioController utiliza los métodos heredados de BaseController.
6. El modelo Servicio valida los datos mediante BaseModel y sus reglas específicas.
7. BaseModel realiza la inserción en MySQL mediante PDO.
8. El controlador devuelve una respuesta JSON con código HTTP 201.
9. La interfaz vuelve a consultar los servicios y actualiza el listado administrativo.

La persistencia se verifica mediante una consulta en MySQL y la API se valida mediante Postman.

## 15.  video

**Video de sustentación:** (https://drive.google.com/file/d/1BZ4kZQNQ7T1tJKfN2eDE_DuKbOSrBhg9/view?usp=sharing)

## 16. Estado del proyecto

Versión académica desarrollada para la evaluación integral del periodo 2026-20.

El sistema cuenta con los módulos principales de autenticación, servicios, profesionales y reservas. Las mejoras adicionales de interfaz, optimización y auditoría integral quedan previstas para futuras versiones.

## 17. Referencias técnicas

- PHP: https://www.php.net/docs.php
- MySQL: https://dev.mysql.com/doc/
- MDN Web Docs: https://developer.mozilla.org/
- Tailwind CSS: https://tailwindcss.com/docs
- Postman: https://learning.postman.com/docs/

## Autor

Sebastian Borda Ojeda

Estudiante de Desarrollo de Software — ISIL.

Proyecto académico de Programación Web Básica, periodo 2026-20.