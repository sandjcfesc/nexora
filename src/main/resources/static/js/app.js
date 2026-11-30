// Nexora - logica del frontend.
// Es una sola pagina: segun el "#" de la URL se dibuja una seccion distinta.

const API = {
    medios: '/api/medios-pago',
    historial: '/api/conciliacion/historial',
    conciliar: '/api/conciliacion'
};

const datos = { medios: [], historial: [] };
const vista = document.getElementById('vista');

const NOMBRE_ESTADO = {
    CONCILIADA: 'Conciliada',
    DIFERENCIA_EXPLICADA: 'Diferencia explicada',
    INCONSISTENTE: 'Inconsistente'
};

// Iconos SVG reutilizables
const ICONO = {
    mas: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
    lista: '<svg viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h10"/></svg>',
    flechas: '<svg viewBox="0 0 24 24"><path d="M7 7h11l-3-3M17 17H6l3 3"/></svg>',
    check: '<svg viewBox="0 0 24 24"><path d="M5 12l5 5L20 7"/></svg>'
};

// ---------- Utilidades ----------

const pesos = valor => new Intl.NumberFormat('es-CO', {
    style: 'currency', currency: 'COP', minimumFractionDigits: 0, maximumFractionDigits: 2
}).format(Number(valor));

const porcentaje = tasa => (Number(tasa) * 100).toLocaleString('es-CO', { maximumFractionDigits: 2 }) + ' %';

const fecha = texto => new Date(texto).toLocaleString('es-CO', {
    day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit'
});

// Evita que un texto se interprete como HTML
const esc = texto => String(texto).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const etiqueta = estado => `<span class="etiqueta ${estado}">${NOMBRE_ESTADO[estado]}</span>`;

const nombreMedio = codigo => (datos.medios.find(m => m.codigo === codigo) || { nombre: codigo }).nombre;

const encabezado = (antetitulo, titulo, texto) => `
    <div class="encabezado">
        <div class="antetitulo">${antetitulo}</div>
        <h1>${titulo}</h1>
        <p class="intro">${texto}</p>
    </div>`;

async function pedir(url, opciones) {
    const resp = await fetch(url, opciones);
    if (!resp.ok) throw new Error('Error ' + resp.status);
    return resp.json();
}

async function cargarDatos() {
    [datos.medios, datos.historial] = await Promise.all([pedir(API.medios), pedir(API.historial)]);
}

// ---------- Seccion: Inicio (resumen en lenguaje claro) ----------

function vistaInicio() {
    const h = datos.historial;
    if (h.length === 0) {
        return `
            ${encabezado('Panel', 'Bienvenido a Nexora', 'Concilia tus ventas con lo que llega al banco y entiende cada diferencia.')}
            <div class="tarjeta hero">
                <p class="grande">Aun no hay conciliaciones</p>
                <p>Registra tu primera venta y aqui veras el resumen de tu negocio en palabras sencillas.</p>
                <div class="acciones">
                    <a class="boton" href="#conciliar">${ICONO.mas} Nueva conciliacion</a>
                    <a class="boton boton-claro" href="#medios">Ver medios de pago</a>
                </div>
            </div>`;
    }

    const suma = campo => h.reduce((total, c) => total + Number(c.resultado[campo]), 0);
    const ventas = suma('montoVenta');
    const abonado = suma('montoAbonado');
    const comisiones = suma('comision');
    const retenciones = suma('retencion');
    const inconsistentes = h.filter(c => c.resultado.estado === 'INCONSISTENTE');
    const sinExplicar = inconsistentes.reduce((t, c) => t + Math.abs(Number(c.resultado.diferenciaNoExplicada)), 0);
    const cuenta = estado => h.filter(c => c.resultado.estado === estado).length;
    const cobrado = ventas > 0 ? (abonado / ventas * 100).toLocaleString('es-CO', { maximumFractionDigits: 1 }) : '0';

    const alerta = inconsistentes.length > 0
        ? `<p class="alerta mala">Hay <strong>${pesos(sinExplicar)}</strong> sin explicacion en ${inconsistentes.length}
           ${inconsistentes.length === 1 ? 'conciliacion' : 'conciliaciones'}. Revisalas en el historial.</p>`
        : `<p class="alerta">Todas las diferencias estan explicadas. No falta dinero.</p>`;

    return `
        ${encabezado('Panel', 'Resumen del negocio', 'Asi va tu negocio, explicado en palabras sencillas.')}

        <div class="tarjeta hero">
            <p>Al banco llego el</p>
            <p class="grande">${cobrado} % <small>de tus ventas</small></p>
            <p>De ${pesos(ventas)} vendidos llegaron ${pesos(abonado)}. Se descontaron
               ${pesos(comisiones)} en comisiones y ${pesos(retenciones)} en retenciones.</p>
            ${alerta}
            <div class="acciones">
                <a class="boton" href="#conciliar">${ICONO.mas} Nueva conciliacion</a>
                <a class="boton boton-claro" href="#historial">${ICONO.lista} Ver historial</a>
            </div>
        </div>

        <div class="indicadores">
            <div class="indicador"><span>Ventas</span><strong>${pesos(ventas)}</strong></div>
            <div class="indicador c2"><span>Abonado</span><strong>${pesos(abonado)}</strong></div>
            <div class="indicador c3"><span>Comisiones</span><strong>${pesos(comisiones)}</strong></div>
            <div class="indicador c4"><span>Retenciones</span><strong>${pesos(retenciones)}</strong></div>
        </div>

        <h2>Estado de las conciliaciones</h2>
        <div class="estados">
            <div class="estado-caja CONCILIADA"><strong>${cuenta('CONCILIADA')}</strong><span>Conciliadas</span></div>
            <div class="estado-caja DIFERENCIA_EXPLICADA"><strong>${cuenta('DIFERENCIA_EXPLICADA')}</strong><span>Explicadas</span></div>
            <div class="estado-caja INCONSISTENTE"><strong>${cuenta('INCONSISTENTE')}</strong><span>Inconsistentes</span></div>
        </div>

        <h2>Ultimos movimientos</h2>
        <div class="lista-movimientos">${h.slice(0, 4).map(tarjetaMovimiento).join('')}</div>`;
}

// ---------- Seccion: Conciliar (con explicacion paso a paso) ----------

function vistaConciliar() {
    const opciones = datos.medios.map(m =>
        `<option value="${esc(m.codigo)}">${esc(m.nombre)} (comision ${porcentaje(m.tasaComision)})</option>`).join('');

    return `
        ${encabezado('Operacion', 'Conciliar una venta', 'Ingresa lo que vendiste y lo que llego al banco. Nexora te explica la diferencia.')}
        <div class="dos-columnas">
            <form id="form-conciliar" class="tarjeta">
                <label class="campo"><span>Medio de pago</span>
                    <select id="medio" required>${opciones}</select>
                </label>
                <p class="ayuda">Las tarifas del medio se usan para explicar la diferencia.</p>
                <label class="campo"><span>Valor de la venta</span>
                    <div class="prefijo"><input id="venta" type="number" inputmode="decimal" min="0" step="0.01" value="250000" required></div>
                </label>
                <label class="campo"><span>Valor que llego al banco</span>
                    <div class="prefijo"><input id="abono" type="number" inputmode="decimal" min="0" step="0.01" value="241500" required></div>
                </label>
                <button class="boton form-boton" type="submit">${ICONO.flechas} Conciliar y guardar</button>
                <div id="error" class="error"></div>
            </form>
            <div id="resultado">
                <div class="placeholder">
                    ${ICONO.flechas.replace('<svg', '<svg')}
                    <p>Aqui aparecera la explicacion paso a paso de la conciliacion.</p>
                </div>
            </div>
        </div>`;
}

function explicacion(registro) {
    const r = registro.resultado;
    const medio = datos.medios.find(m => m.codigo === registro.medioPago);
    const esperado = Number(r.montoVenta) - Number(r.comision) - Number(r.retencion);
    const diferencia = Number(r.diferenciaNoExplicada);

    const textos = {
        CONCILIADA: ['Todo cuadra', 'Lo que vendiste es exactamente lo que llego al banco.'],
        DIFERENCIA_EXPLICADA: ['La diferencia esta explicada',
            `Llego menos dinero, pero se debe a la comision y la retencion de ${esc(medio ? medio.nombre : registro.medioPago)}.`],
        INCONSISTENTE: [diferencia > 0 ? 'Falta dinero' : 'Llego dinero de mas',
            `Hay ${pesos(Math.abs(diferencia))} que no se explican con comisiones ni retenciones. Conviene revisarlo con el banco.`]
    };
    const [titulo, texto] = textos[r.estado];

    return `
        <div class="tarjeta">
            <h2 style="margin-top:0">Explicacion paso a paso</h2>
            <ol class="pasos">
                <li><span>Venta registrada</span><span>${pesos(r.montoVenta)}</span></li>
                <li><span>Comision ${medio ? '(' + porcentaje(medio.tasaComision) + ')' : ''}</span><span class="menos">- ${pesos(r.comision)}</span></li>
                <li><span>Retencion ${medio ? '(' + porcentaje(medio.tasaRetencion) + ')' : ''}</span><span class="menos">- ${pesos(r.retencion)}</span></li>
                <li class="total"><span>Deberia llegar al banco</span><span>${pesos(esperado)}</span></li>
                <li class="total"><span>Llego al banco</span><span>${pesos(r.montoAbonado)}</span></li>
            </ol>
            <div class="veredicto ${r.estado}">
                <strong>${titulo}</strong>${texto}
            </div>
        </div>`;
}

function activarConciliar() {
    const form = document.getElementById('form-conciliar');
    form.addEventListener('submit', async e => {
        e.preventDefault();
        const boton = form.querySelector('button');
        const error = document.getElementById('error');
        error.textContent = '';
        boton.disabled = true;
        try {
            const registro = await pedir(API.conciliar, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    venta: document.getElementById('venta').value,
                    abono: document.getElementById('abono').value,
                    medioPago: document.getElementById('medio').value
                })
            });
            datos.historial.unshift(registro);
            document.getElementById('resultado').innerHTML = explicacion(registro);
            document.getElementById('resultado').scrollIntoView({ behavior: 'smooth', block: 'start' });
        } catch (err) {
            error.textContent = 'No se pudo conciliar. Revisa los datos o la conexion.';
        } finally {
            boton.disabled = false;
        }
    });
}

// ---------- Seccion: Historial ----------

let filtroActual = 'TODOS';

function tarjetaMovimiento(c) {
    const r = c.resultado;
    return `
        <div class="tarjeta">
            <div class="movimiento">
                <div>
                    <div class="medio">${esc(nombreMedio(c.medioPago))}</div>
                    <div class="fecha">#${c.id} - ${fecha(c.fecha)}</div>
                </div>
                <div class="montos">
                    <div>${pesos(r.montoVenta)}</div>
                    ${etiqueta(r.estado)}
                </div>
            </div>
            <div class="detalle">
                Llego ${pesos(r.montoAbonado)} - comision ${pesos(r.comision)} - retencion ${pesos(r.retencion)}
                ${Number(r.diferenciaNoExplicada) !== 0 ? ' - sin explicar ' + pesos(Math.abs(r.diferenciaNoExplicada)) : ''}
            </div>
        </div>`;
}

function vistaHistorial() {
    const filtros = ['TODOS', 'CONCILIADA', 'DIFERENCIA_EXPLICADA', 'INCONSISTENTE'];
    const lista = datos.historial.filter(c => filtroActual === 'TODOS' || c.resultado.estado === filtroActual);

    return `
        ${encabezado('Registros', 'Historial', `${datos.historial.length} conciliaciones guardadas en la base de datos.`)}
        <div class="filtros">
            ${filtros.map(f => `<button class="filtro ${f === filtroActual ? 'activo' : ''}" data-filtro="${f}">
                ${f === 'TODOS' ? 'Todas' : NOMBRE_ESTADO[f]}</button>`).join('')}
        </div>
        ${lista.length
            ? `<div class="lista-movimientos">${lista.map(tarjetaMovimiento).join('')}</div>`
            : '<div class="tarjeta vacio">No hay conciliaciones con este estado.</div>'}`;
}

function activarHistorial() {
    vista.querySelectorAll('.filtro').forEach(b => b.addEventListener('click', () => {
        filtroActual = b.dataset.filtro;
        mostrar('historial');
    }));
}

// ---------- Seccion: Medios de pago ----------

function vistaMedios() {
    const base = 100000;
    const maxTasa = Math.max(...datos.medios.map(m => Number(m.tasaComision)), 0.01);
    return `
        ${encabezado('Configuracion', 'Medios de pago', 'Tarifas que cobra cada medio. Con ellas Nexora explica las diferencias.')}
        <div class="lista-medios">
            ${datos.medios.map(m => {
                const recibe = base - base * m.tasaComision - base * m.tasaRetencion;
                const ancho = Number(m.tasaComision) / maxTasa * 100;
                return `
                <div class="tarjeta">
                    <div class="medio-cabecera">
                        <div class="medio-icono">${esc(m.nombre.charAt(0))}</div>
                        <div>
                            <div class="medio-nombre">${esc(m.nombre)}</div>
                            <div class="medio-codigo">${esc(m.codigo)}</div>
                        </div>
                    </div>
                    <div class="medio-fila"><span>Comision</span><strong>${porcentaje(m.tasaComision)}</strong></div>
                    <div class="barra-tasa"><i style="width:${ancho}%"></i></div>
                    <div class="medio-fila"><span>Retencion</span><strong>${porcentaje(m.tasaRetencion)}</strong></div>
                    <div class="detalle">Por cada ${pesos(base)} vendidos llegan <strong>${pesos(recibe)}</strong> al banco.</div>
                </div>`;
            }).join('')}
        </div>`;
}

// ---------- Navegacion ----------

const SECCIONES = {
    inicio: { dibujar: vistaInicio },
    conciliar: { dibujar: vistaConciliar, activar: activarConciliar },
    historial: { dibujar: vistaHistorial, activar: activarHistorial },
    medios: { dibujar: vistaMedios }
};

function mostrar(ruta) {
    const seccion = SECCIONES[ruta] || SECCIONES.inicio;
    vista.innerHTML = seccion.dibujar();
    // Reinicia la animacion de entrada
    vista.style.animation = 'none';
    vista.offsetHeight;
    vista.style.animation = '';
    if (seccion.activar) seccion.activar();
    document.querySelectorAll('.menu a').forEach(a =>
        a.classList.toggle('activo', a.dataset.ruta === (SECCIONES[ruta] ? ruta : 'inicio')));
}

async function navegar() {
    const ruta = location.hash.replace('#', '') || 'inicio';
    try {
        await cargarDatos();
        mostrar(ruta);
    } catch (e) {
        vista.innerHTML = `
            <div class="tarjeta vacio">
                <p>No se pudo conectar con el servidor de Nexora.</p>
                <button class="boton" onclick="navegar()">Reintentar</button>
            </div>`;
    }
    window.scrollTo(0, 0);
}

// ---------- Pantalla de bienvenida ----------

function ocultarSplash() {
    const splash = document.getElementById('splash');
    if (!splash) return;
    // Solo se muestra la primera vez que se abre la app en la sesion
    const yaVisto = sessionStorage.getItem('nexora-splash');
    sessionStorage.setItem('nexora-splash', '1');
    setTimeout(() => {
        splash.classList.add('oculto');
        setTimeout(() => splash.remove(), 600);
    }, yaVisto ? 0 : 2200);
}

// ---------- Inicio de la app ----------

window.addEventListener('hashchange', navegar);

const avisoRed = document.getElementById('estado-red');
window.addEventListener('offline', () => avisoRed.hidden = false);
window.addEventListener('online', () => { avisoRed.hidden = true; navegar(); });

if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
}

ocultarSplash();
navegar();
