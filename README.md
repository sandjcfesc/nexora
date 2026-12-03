# Nexora
**Plataforma web de conciliación financiera multicanal para pymes**
Proyecto de Introducción a la Ingeniería del Software — FESC, 2026

> Nexora no se limita a decir "falta plata": **explica** cada diferencia.
> Ante una venta de **$250.000** con un abono bancario de **$241.500**, el sistema
> identifica **$7.500 de comisión** del medio de pago y **$1.000 de retención**.

---

## Arquitectura: Hexagonal (Ports & Adapters)

La lógica de negocio (dominio) está **aislada** del framework, la base de datos y la web.
Las dependencias siempre apuntan **hacia el dominio**, nunca al revés.

```mermaid
flowchart LR
    subgraph IN[Adaptadores de entrada]
        PWA[Frontend PWA<br/>HTML, CSS, JS]
        WEB[ConciliacionController<br/>API REST]
    end
    subgraph CORE[Núcleo]
        APP[ConciliarVentaUseCase<br/>caso de uso]
        DOM[MotorConciliacion<br/>dominio]
        PORT[[Puertos<br/>MedioPagoRepository<br/>ConciliacionRepository]]
    end
    subgraph OUT[Adaptadores de salida]
        ADP[Adaptadores JPA]
        DB[(PostgreSQL<br/>nexora_db)]
    end
    PWA -- HTTP / JSON --> WEB --> APP --> DOM
    APP --> PORT
    ADP -. implementa .-> PORT
    ADP --> DB
```

#### Estructura de paquetes

```
nexora_backend/
├── domain/                        Reglas de negocio puras (Java sin Spring)
│   ├── model/                     MedioPago, ResultadoConciliacion, EstadoConciliacion, ConciliacionRegistrada
│   ├── repository/                Puertos (interfaces): MedioPagoRepository, ConciliacionRepository
│   └── service/                   MotorConciliacion
├── application/                   Casos de uso que coordinan el dominio y los puertos
│   ├── dto/                       ConciliarRequest
│   └── usecase/                   ConciliarVentaUseCase
└── infrastructure/
    ├── config/                    BeanConfig (crea los objetos), DatosIniciales (medios de pago)
    └── adapter/
        ├── in/web/                ConciliacionController (API REST)
        └── out/persistence/       Entidades JPA, repositorios Spring Data y adaptadores
```

### Recorrido de una petición

1. El usuario llena el formulario en la PWA y esta envía `POST /api/conciliacion`.
2. `ConciliacionController` (adaptador de entrada) recibe el JSON y llama al caso de uso.
3. `ConciliarVentaUseCase` busca las tarifas del medio de pago por medio del puerto `MedioPagoRepository`.
4. `MotorConciliacion` (dominio) calcula comisión, retención, diferencia y estado.
5. El resultado se guarda por medio del puerto `ConciliacionRepository`, que en la práctica implementa un adaptador JPA sobre PostgreSQL.

El dominio nunca sabe que existe PostgreSQL ni HTTP: solo conoce interfaces.

**¿Por qué hexagonal?**
- El dominio se prueba en **milisegundos**, sin levantar Spring ni la base de datos.
- Se pueden agregar canales nuevos (voz, WhatsApp, bot telefónico) como adaptadores **sin tocar el núcleo**.
- Cambiar de base de datos solo afecta a `out/persistence`.

---

## Base de datos

PostgreSQL 18, base `nexora_db`. La conexión se hace con el driver JDBC de PostgreSQL y el pool
de conexiones HikariCP. Las tablas se generan desde las entidades JPA con Hibernate
(`spring.jpa.hibernate.ddl-auto=update`).

| Tabla | Columnas principales | Descripción |
|---|---|---|
| `medio_pago` | `codigo` (PK), `nombre`, `tasa_comision`, `tasa_retencion` | Medios de pago y sus tarifas, se cargan al arrancar: Datáfono, Nequi, Pasarela web y Efectivo |
| `conciliacion` | `id` (PK), `medio_pago_codigo` (FK), `monto_venta`, `monto_abonado`, `comision`, `retencion`, `diferencia_no_explicada`, `estado`, `fecha` | Historial de resultados del motor |

Relación: una conciliación pertenece a un medio de pago (`@ManyToOne`, llave foránea `medio_pago_codigo`).
Los montos son `DECIMAL(14,2)`.

## API REST

| Método | Ruta | Descripción |
|---|---|---|
| `GET` | `/api/medios-pago` | Lista los medios de pago con sus tarifas |
| `POST` | `/api/conciliacion` | Concilia una venta con las tarifas del medio de pago y guarda el resultado. Cuerpo: `{"venta": 250000, "abono": 241500, "medioPago": "DATAFONO"}` |
| `GET` | `/api/conciliacion/historial` | Lista las conciliaciones guardadas |
| `GET` | `/api/conciliacion?venta=&abono=&comision=&retencion=` | Solo calcula, no guarda |

## Frontend (PWA)

Aplicación web progresiva servida por el mismo Spring Boot en `http://localhost:8080`.
Funciona en celular y en computador, y se puede instalar desde Chrome.

- **Inicio:** Resumen en lenguaje claro (porcentaje cobrado, comisiones, retenciones y alertas).
- **Conciliar:** Formulario con explicación paso a paso del resultado.
- **Historial:** Conciliaciones guardadas, con filtros por estado.
- **Medios:** Tarifas de cada medio de pago.

Archivos en `src/main/resources/static`: `index.html`, `css/app.css`, `js/app.js`,
`manifest.json` (datos para instalar la app) y `sw.js` (service worker, guarda la app en caché).

El documento inicial planteaba React. Por tiempo se implementó con HTML, CSS y JavaScript sin
framework; migrar a React queda como mejora.

---

## Pruebas unitarias

Herramientas: **JUnit 5** y **Mockito**.
Metodología: **TDD** en el motor: primero se escribe la prueba, se ve fallar y luego se implementa.
Cada prueba sigue el patrón Preparar, Ejecutar, Verificar.

### Motor de conciliación (`MotorConciliacionTest`)

Lógica pura, sin dependencias: se prueba directamente.

| Prueba | Escenario | Resultado esperado |
|---|---|---|
| `explicaComisionYRetencion` | Venta $250.000, abono $241.500, comisión 3 %, retención 0,4 % | Comisión $7.500, retención $1.000, `DIFERENCIA_EXPLICADA` |
| `ventaSinComisionesQuedaConciliada` | Pago en efectivo de $100.000 | `CONCILIADA` |
| `detectaDineroFaltante` | Venta $250.000, abono $239.500 | $2.000 sin explicar, `INCONSISTENTE` |

### Caso de uso (`ConciliarVentaUseCaseTest`)

El caso de uso depende de los repositorios, así que se reemplazan por **mocks de Mockito**.
La prueba no toca PostgreSQL.

| Prueba | Escenario | Resultado esperado |
|---|---|---|
| `usaTarifasDelMedioYGuardaResultado` | El mock devuelve Datáfono (3 % y 0,4 %) | Comisión $7.500, `DIFERENCIA_EXPLICADA` y se llama a `guardar` (`verify`) |
| `medioInexistenteNoGuarda` | El medio de pago no existe | Lanza `IllegalArgumentException` y nunca llama a `guardar` (`verify(..., never())`) |

**Decisión técnica:** los montos usan `BigDecimal` con 2 decimales y redondeo `HALF_UP`,
nunca `double`, para evitar errores de redondeo con dinero.

### Ejecutar las pruebas

```bash
./mvnw test -Dtest="MotorConciliacionTest,ConciliarVentaUseCaseTest"
```

`NexoraBackendApplicationTests` no es una prueba unitaria: levanta toda la aplicación y necesita
PostgreSQL y la variable `DB_PASSWORD`. Por eso el comando anterior ejecuta solo las pruebas unitarias.

---

## Stack

| Capa | Tecnología |
|---|---|
| Backend | Java 17, Spring Boot 4, Spring Data JPA, Hibernate |
| Base de datos | PostgreSQL 18 |
| Frontend | HTML, CSS y JavaScript (PWA) |
| Pruebas | JUnit 5, Mockito |
| Gestión | Scrum en Atlassian Jira, Git + GitHub |

## Cómo ejecutar

Requisitos: Java 17 y PostgreSQL con una base llamada `nexora_db`.
La contraseña **no** está en el código: se define en la variable de entorno `DB_PASSWORD`.

**Opción 1, en desarrollo:**
```bash
./mvnw spring-boot:run
```

**Opción 2, como ejecutable (.jar):**
```bash
./mvnw package -DskipTests
java -jar target/nexora-backend-0.0.1-SNAPSHOT.jar
```

Luego abrir `http://localhost:8080`.

## Estado del proyecto

- [x] Esqueleto Spring Boot con conexión segura a PostgreSQL
- [x] Arquitectura hexagonal con puertos y adaptadores
- [x] Motor de conciliación con desglose de comisión y retención
- [x] Persistencia con JPA: medios de pago e historial de conciliaciones
- [x] API REST
- [x] Frontend PWA responsive
- [x] Pruebas unitarias con JUnit 5 y Mockito
- [ ] Importación de ventas y movimientos bancarios desde CSV
- [ ] Autenticación con JWT
- [ ] Integración continua con GitHub Actions
