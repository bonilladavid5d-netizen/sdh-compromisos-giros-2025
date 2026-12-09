/* Ejecución presupuestal de Bogotá · Cierre 2025.
 * Lee window.DATOS (generado por scripts/construir_datos.py) y calcula todo en
 * el navegador desde los registros originales: suma importes y luego divide.
 * La selección vive en la URL (#sector=…&entidad=…&tipo=…&orden=pp), así que
 * recargar, compartir y usar Atrás/Adelante restauran la misma vista.
 */
(function () {
  "use strict";

  var D = window.DATOS;
  var R = D.registros;
  var TODOS = "";
  var PP = " p. p.";

  // ---------- Formato (es-CO: punto de miles, coma decimal) ----------
  function miles(n) {
    var s = Math.abs(Math.round(n)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    return (n < 0 ? "−" : "") + s;
  }
  function dec(n, d) {
    var s = Math.abs(n).toFixed(d).split(".");
    var entero = s[0].replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    return (n < 0 && Number(s.join(".")) !== 0 ? "−" : "") + entero + (d ? "," + s[1] : "");
  }
  function cop(n) { return miles(n) + " COP"; }
  function pct(x) { return x === null ? "No aplica" : dec(x * 100, 2) + " %"; }
  function pp(x) { return x === null ? "No aplica" : dec(x, 2) + PP; }
  function millones(n) {
    if (n === 0) return "0 COP";
    if (Math.abs(n) < 1e6) return cop(n);
    return miles(Math.round(n / 1e6)) + " millones";
  }
  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; });
  }
  function cifraGrande(n) {
    var a = Math.abs(n);
    if (a >= 1e12) return esc(dec(n / 1e12, 3)) + " <small>billones de COP</small>";
    if (a >= 1e9) return esc(miles(Math.round(n / 1e6))) + " <small>millones de COP</small>";
    return esc(miles(n)) + " <small>COP</small>";
  }

  // ---------- Cálculo ----------
  function agregar(filas) {
    var a = { filas: filas.length, inicial: 0, disponible: 0, compromisos: 0, giros: 0 };
    filas.forEach(function (f) {
      a.inicial += f.inicial; a.disponible += f.disponible;
      a.compromisos += f.compromisos; a.giros += f.giros;
    });
    a.dif = a.compromisos - a.giros;
    a.tasaC = a.disponible ? a.compromisos / a.disponible : null;
    a.tasaG = a.disponible ? a.giros / a.disponible : null;
    a.brecha = a.tasaC === null ? null : (a.tasaC - a.tasaG) * 100;
    a.var = a.inicial ? (a.disponible - a.inicial) / a.inicial : null;
    return a;
  }
  function filtrar(e) {
    return R.filter(function (f) {
      return (!e.sector || f.sector === e.sector) &&
             (!e.entidad || f.codigo === e.entidad) &&
             (!e.tipo || f.tipo_gasto === e.tipo);
    });
  }
  function unicos(arr) { return arr.filter(function (v, i) { return arr.indexOf(v) === i; }); }
  var sectores = unicos(R.map(function (f) { return f.sector; })).sort(function (a, b) { return a.localeCompare(b, "es"); });
  var tipos = ["Funcionamiento", "Inversión directa", "Servicio de la deuda", "Transferencias"].filter(function (t) {
    return R.some(function (f) { return f.tipo_gasto === t; });
  });
  var entidades = {};
  R.forEach(function (f) { entidades[f.codigo] = { codigo: f.codigo, nombre: f.entidad, sector: f.sector }; });
  var listaEntidades = Object.keys(entidades).sort().map(function (k) { return entidades[k]; });
  function nombreEntidad(c) { return c + " · " + entidades[c].nombre; }

  // ---------- Estado en la URL ----------
  var estado;

  function leerHash() {
    var p = new URLSearchParams(location.hash.replace(/^#/, ""));
    var e = { sector: p.get("sector") || TODOS, entidad: p.get("entidad") || TODOS, tipo: p.get("tipo") || TODOS, orden: p.get("orden") === "pp" ? "pp" : "cop" };
    if (e.sector && sectores.indexOf(e.sector) < 0) e.sector = TODOS;
    if (e.tipo && tipos.indexOf(e.tipo) < 0) e.tipo = TODOS;
    if (e.entidad && !entidades[e.entidad]) e.entidad = TODOS;
    if (e.entidad) e.sector = entidades[e.entidad].sector;   // la entidad determina su sector
    return e;
  }
  function hashDe(e) {
    var p = new URLSearchParams();
    if (e.sector) p.set("sector", e.sector);
    if (e.entidad) p.set("entidad", e.entidad);
    if (e.tipo) p.set("tipo", e.tipo);
    if (e.orden !== "cop") p.set("orden", e.orden);
    var h = p.toString();
    return h ? "#" + h : "";
  }
  function fijar(cambios) {
    var nuevo = { sector: estado.sector, entidad: estado.entidad, tipo: estado.tipo, orden: estado.orden };
    Object.keys(cambios).forEach(function (k) { nuevo[k] = cambios[k]; });
    if (cambios.hasOwnProperty("sector") && !cambios.hasOwnProperty("entidad") && nuevo.entidad &&
        entidades[nuevo.entidad].sector !== nuevo.sector) {
      nuevo.entidad = TODOS;
    }
    if (nuevo.entidad) nuevo.sector = entidades[nuevo.entidad].sector;
    var h = hashDe(nuevo);
    var actual = location.hash === "#" ? "" : location.hash;
    if (h !== actual) {
      // Cada cambio crea una entrada de historial: Atrás y Adelante la restauran.
      history.pushState(null, "", location.pathname + location.search + h);
    }
    estado = nuevo;
    pintar();
  }

  // ---------- Elementos ----------
  var $ = function (id) { return document.getElementById(id); };
  var selSector = $("f-sector"), selEntidad = $("f-entidad"), selTipo = $("f-tipo");
  var detalle = $("detalle");
  var filtrosEl = $("filtros");
  var movil = window.matchMedia("(max-width: 640px)");

  function texto(id, t) { $(id).textContent = t; }
  function html(id, h) { $(id).innerHTML = h; }

  function opciones(sel, items, valor, rotuloTodos) {
    sel.innerHTML = "";
    var o = document.createElement("option");
    o.value = TODOS; o.textContent = rotuloTodos; sel.appendChild(o);
    items.forEach(function (it) {
      var op = document.createElement("option");
      op.value = it.valor; op.textContent = it.texto; sel.appendChild(op);
    });
    sel.value = valor;
  }

  function pintarFiltros() {
    opciones(selSector, sectores.map(function (s) { return { valor: s, texto: s }; }), estado.sector, "Todos los sectores");
    var ents = listaEntidades.filter(function (e) { return !estado.sector || e.sector === estado.sector; });
    opciones(selEntidad, ents.map(function (e) { return { valor: e.codigo, texto: nombreEntidad(e.codigo) }; }), estado.entidad,
      estado.sector ? "Todas las entidades del sector" : "Todas las entidades");
    opciones(selTipo, tipos.map(function (t) { return { valor: t, texto: t }; }), estado.tipo, "Todos los tipos de gasto");
    var partes = [estado.entidad ? nombreEntidad(estado.entidad) : (estado.sector || "Bogotá, todos los sectores")];
    partes.push(estado.tipo || "todos los tipos de gasto");
    texto("filtros-resumen", partes.join(" · "));
    document.querySelectorAll(".selector button").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.dataset.orden === estado.orden));
    });
  }

  function pintarRuta() {
    var nav = $("ruta");
    nav.innerHTML = "";
    var pasos = [{ texto: "Bogotá", cambio: { sector: TODOS, entidad: TODOS }, etiqueta: "Volver al consolidado de Bogotá" }];
    if (estado.sector) pasos.push({ texto: estado.sector, cambio: { entidad: TODOS }, etiqueta: "Volver a " + estado.sector });
    if (estado.entidad) pasos.push({ texto: nombreEntidad(estado.entidad) });
    pasos.forEach(function (p, i) {
      if (i) {
        var s = document.createElement("span"); s.className = "sep"; s.setAttribute("aria-hidden", "true"); s.textContent = "›";
        nav.appendChild(s);
      }
      if (i < pasos.length - 1) {
        var b = document.createElement("button");
        b.type = "button"; b.textContent = p.texto; b.setAttribute("aria-label", p.etiqueta);
        b.addEventListener("click", function () { fijar(p.cambio); });
        nav.appendChild(b);
      } else {
        var a = document.createElement("span");
        a.className = "actual"; a.textContent = p.texto; a.setAttribute("aria-current", "page");
        nav.appendChild(a);
      }
    });
    if (estado.tipo) {
      var t = document.createElement("span"); t.className = "etiqueta-tipo"; t.textContent = estado.tipo;
      nav.appendChild(t);
    }
  }

  function pintarVacio() {
    var donde = estado.entidad ? nombreEntidad(estado.entidad) : (estado.sector || "Bogotá");
    texto("vacio-texto", estado.tipo
      ? donde + " no tiene registros de " + estado.tipo.toLowerCase() + " en el archivo. Quita ese filtro para ver sus demás tipos de gasto."
      : "Ningún registro cumple los filtros elegidos.");
    var accion = $("vacio-accion");
    accion.textContent = estado.tipo ? "Quitar el filtro de tipo de gasto" : "Volver a Bogotá";
    accion.onclick = function () { fijar(estado.tipo ? { tipo: TODOS } : { sector: TODOS, entidad: TODOS }); };
  }

  function pintarResumen(filas, a) {
    html("t-dif", cifraGrande(a.dif));
    texto("t-dif-exacto", cop(a.dif));
    var partes = [];
    var sufijo = estado.tipo ? " (" + estado.tipo.toLowerCase() + ")" : "";
    if (estado.entidad) {
      var sec = agregar(filtrar({ sector: estado.sector, tipo: estado.tipo }));
      partes.push(pct(sec.dif ? a.dif / sec.dif : null) + " de " + estado.sector + sufijo);
    }
    if (estado.sector) {
      var base = agregar(filtrar({ tipo: estado.tipo }));
      partes.push(pct(base.dif ? a.dif / base.dif : null) + " del total de Bogotá" + sufijo);
    } else if (estado.tipo) {
      var todo = agregar(R);
      partes.push(pct(todo.dif ? a.dif / todo.dif : null) + " del total de Bogotá");
    }
    texto("t-dif-part", partes.join(" · "));
    var n = filas.length, reg = n === 1 ? "registro" : "registros";
    texto("ir-detalle", "Ver los " + n + " " + reg + " en detalle ↓");

    texto("t-tasa-c", pct(a.tasaC));
    texto("t-tasa-g", pct(a.tasaG));
    texto("t-brecha", pp(a.brecha));
    $("m-comp").style.width = a.tasaC === null ? "0" : Math.min(a.tasaC * 100, 100).toFixed(2) + "%";
    $("m-giros").style.width = a.tasaG === null ? "0" : Math.min(a.tasaG * 100, 100).toFixed(2) + "%";
    texto("t-tasas-nota", a.disponible === 0
      ? "El disponible de la selección es cero: los registros son válidos, pero las tasas no se pueden calcular."
      : "Mismo denominador para las dos: disponible de " + cop(a.disponible) + ".");

    // En móvil las tarjetas de tasas y disponible van después del ranking; este resumen las anticipa.
    html("t-resumen-movil",
      "Compromisos <span class=\"mono\">" + esc(pct(a.tasaC)) + "</span> · Giros <span class=\"mono\">" + esc(pct(a.tasaG)) +
      "</span> del disponible<br>Disponible <span class=\"mono\">" + esc(cifraGrande(a.disponible).replace(/<[^>]+>/g, "")) +
      "</span> · frente al inicial <span class=\"mono\">" + esc(a.var === null ? "No aplica" : dec(a.var * 100, 2) + "\u00a0%") + "</span>");
    html("t-disp", cifraGrande(a.disponible));
    texto("t-disp-exacto", cop(a.disponible));
    texto("t-disp-var", cop(a.disponible - a.inicial) + " (" + (a.var === null ? "No aplica" : dec(a.var * 100, 2) + " %") + ")");
  }

  function grupos(filas) {
    var nivel, clave, nombre;
    if (estado.entidad) {
      nivel = "tipo"; clave = function (f) { return f.tipo_gasto; }; nombre = function (k) { return k; };
    } else if (estado.sector) {
      nivel = "entidad"; clave = function (f) { return f.codigo; }; nombre = nombreEntidad;
    } else {
      nivel = "sector"; clave = function (f) { return f.sector; }; nombre = function (k) { return k; };
    }
    var mapa = {};
    filas.forEach(function (f) { (mapa[clave(f)] = mapa[clave(f)] || []).push(f); });
    var lista = Object.keys(mapa).map(function (k) {
      var a = agregar(mapa[k]); a.clave = k; a.nombre = nombre(k); return a;
    });
    lista.sort(estado.orden === "pp"
      ? function (x, y) { return (x.brecha === null) - (y.brecha === null) || (y.brecha || 0) - (x.brecha || 0) || x.nombre.localeCompare(y.nombre, "es"); }
      : function (x, y) { return y.dif - x.dif || x.nombre.localeCompare(y.nombre, "es"); });
    return { nivel: nivel, lista: lista };
  }

  function pintarRanking(filas, total) {
    var ol = $("grafico");
    ol.innerHTML = "";
    var g = grupos(filas);
    var enPP = estado.orden === "pp";
    var porNivel = {
      sector: "por sector",
      entidad: "por entidad de " + estado.sector,
      tipo: "por tipo de gasto · " + (estado.entidad ? nombreEntidad(estado.entidad) : "")
    };
    var siguiente = { sector: "Haz clic o toca un sector para ver sus entidades.", entidad: "Haz clic o toca una entidad para ver sus tipos de gasto.", tipo: "" };
    texto("titulo-grafico", (enPP ? "Diferencia entre tasas " : "Compromisos menos giros ") + porNivel[g.nivel]);
    texto("sub-grafico", (enPP
      ? "Puntos porcentuales (p. p.): tasa de compromisos menos tasa de giros sobre el disponible de cada grupo. Compara grupos de distinto tamaño; los que no tienen disponible van al final como «No aplica». "
      : "Pesos (COP): lo comprometido que falta girar. Pesa más donde el presupuesto es grande. ") + siguiente[g.nivel]);
    texto("col-nombre", { sector: "Sector", entidad: "Entidad", tipo: "Tipo de gasto" }[g.nivel]);
    texto("col-valor", enPP ? "Dif. tasas · p. p." : "Monto · COP");
    texto("col-otra", enPP ? "Monto · COP" : "Dif. tasas");

    var valor = function (a) { return enPP ? a.brecha : a.dif; };
    var max = Math.max.apply(null, g.lista.map(function (a) { return Math.max(valor(a) || 0, 0); })) || 1;
    var abre = g.nivel !== "tipo";
    g.lista.forEach(function (a) {
      var li = document.createElement("li");
      var el = document.createElement(abre ? "button" : "div");
      el.className = "barra";
      var v = valor(a);
      var vTexto = enPP ? pp(v) : millones(v);
      var oTexto = enPP ? millones(a.dif) : pp(a.brecha);
      var ancho = v === null ? 0 : Math.max(v, 0) / max * 100;
      el.innerHTML =
        '<span class="barra-nombre"></span>' +
        '<span class="barra-pista" aria-hidden="true"><span class="barra-relleno"></span></span>' +
        '<span class="barra-valor"></span>' +
        '<span class="barra-otra"></span>' +
        '<span class="barra-ir" aria-hidden="true">' + (abre ? "›" : "") + "</span>";
      el.querySelector(".barra-nombre").textContent = a.nombre;
      el.querySelector(".barra-relleno").style.width = ancho.toFixed(3) + "%";
      var ve = el.querySelector(".barra-valor"); ve.textContent = vTexto; if (v === null) ve.classList.add("na");
      var oe = el.querySelector(".barra-otra");
      oe.textContent = (movil.matches ? (enPP ? "Monto: " : "Diferencia entre tasas: ") : "") + oTexto;
      var descr = [a.nombre, "compromisos menos giros " + cop(a.dif), "diferencia entre tasas " + pp(a.brecha),
        "compromisos sobre disponible " + pct(a.tasaC), "giros sobre disponible " + pct(a.tasaG),
        "participación en la vista " + pct(total.dif ? a.dif / total.dif : null)].join("; ") + ".";
      el.title = "Compromisos − giros: " + cop(a.dif) + "\nCompromisos / disponible: " + pct(a.tasaC) + "\nGiros / disponible: " + pct(a.tasaG);
      if (abre) {
        el.type = "button";
        el.setAttribute("aria-label", descr + (g.nivel === "sector" ? " Abrir sus entidades." : " Abrir sus tipos de gasto."));
        el.addEventListener("click", function () {
          fijar(g.nivel === "sector" ? { sector: a.clave, entidad: TODOS } : { entidad: a.clave });
          // Conserva el foco del teclado en la nueva vista del ranking.
          $("titulo-grafico").focus({ preventScroll: true });
          $("ruta").scrollIntoView({ block: "nearest" });
        });
      } else {
        el.setAttribute("role", "group");
        el.setAttribute("aria-label", descr);
      }
      li.appendChild(el);
      ol.appendChild(li);
    });
  }

  function celda(tr, t, clase) {
    var td = document.createElement("td");
    td.textContent = t;
    if (clase) td.className = clase;
    tr.appendChild(td);
  }

  function pintarTabla(filas, a) {
    var n = filas.length;
    texto("detalle-resumen", "Ver detalle de la selección (" + n + (n === 1 ? " registro)" : " registros)"));
    var tbody = document.querySelector("#tabla tbody"), tfoot = document.querySelector("#tabla tfoot");
    tbody.innerHTML = ""; tfoot.innerHTML = "";
    filas.slice().sort(function (x, y) {
      return (y.compromisos - y.giros) - (x.compromisos - x.giros) || x.fila_excel - y.fila_excel;
    }).forEach(function (f) {
      var tr = document.createElement("tr");
      var tc = f.disponible ? f.compromisos / f.disponible : null, tg = f.disponible ? f.giros / f.disponible : null;
      celda(tr, nombreEntidad(f.codigo));
      celda(tr, f.sector);
      celda(tr, f.tipo_gasto);
      celda(tr, miles(f.disponible), "num");
      celda(tr, miles(f.compromisos), "num");
      celda(tr, miles(f.giros), "num");
      celda(tr, miles(f.compromisos - f.giros), "num");
      celda(tr, pct(tc), "num" + (tc === null ? " na" : ""));
      celda(tr, pct(tg), "num" + (tg === null ? " na" : ""));
      celda(tr, String(f.fila_excel), "num");
      tbody.appendChild(tr);
    });
    var tr2 = document.createElement("tr");
    celda(tr2, "Total de la selección (" + n + (n === 1 ? " registro)" : " registros)"));
    celda(tr2, ""); celda(tr2, "");
    celda(tr2, miles(a.disponible), "num");
    celda(tr2, miles(a.compromisos), "num");
    celda(tr2, miles(a.giros), "num");
    celda(tr2, miles(a.dif), "num");
    celda(tr2, pct(a.tasaC), "num" + (a.tasaC === null ? " na" : ""));
    celda(tr2, pct(a.tasaG), "num" + (a.tasaG === null ? " na" : ""));
    celda(tr2, "", "num");
    tfoot.appendChild(tr2);
  }

  function pintar() {
    var filas = filtrar(estado);
    var a = agregar(filas);
    pintarFiltros();
    pintarRuta();
    var vacio = filas.length === 0;
    $("vacio").hidden = !vacio;
    $("tablero").hidden = vacio;
    if (vacio) { pintarVacio(); return; }
    pintarResumen(filas, a);
    pintarRanking(filas, a);
    pintarTabla(filas, a);
  }

  // ---------- Eventos ----------
  selSector.addEventListener("change", function () { fijar({ sector: selSector.value, entidad: TODOS }); });
  selEntidad.addEventListener("change", function () { fijar({ entidad: selEntidad.value }); });
  selTipo.addEventListener("change", function () { fijar({ tipo: selTipo.value }); });
  $("restablecer").addEventListener("click", function () { fijar({ sector: TODOS, entidad: TODOS, tipo: TODOS, orden: "cop" }); });
  document.querySelectorAll(".selector button").forEach(function (b) {
    b.addEventListener("click", function () { fijar({ orden: b.dataset.orden }); });
  });
  $("ir-detalle").addEventListener("click", function (ev) {
    ev.preventDefault();
    detalle.open = true;
    detalle.scrollIntoView({ block: "start" });
    detalle.querySelector("summary").focus({ preventScroll: true });
  });
  function restaurar() { estado = leerHash(); pintar(); }
  window.addEventListener("popstate", restaurar);
  window.addEventListener("hashchange", restaurar);

  // Filtros: visibles en escritorio, plegados en móvil.
  function ajustarFiltros() { filtrosEl.open = !movil.matches; }
  if (movil.addEventListener) movil.addEventListener("change", function () { ajustarFiltros(); pintar(); });
  ajustarFiltros();

  texto("equivalencias", D.equivalencias_rotulos.map(function (e) { return "«" + e.original + "» → «" + e.visible + "»"; }).join("; "));
  texto("fuente", D.fuente.archivo + ", hoja " + D.fuente.hoja + ", tabla " + D.fuente.tabla + " (" + D.fuente.rango + "), " +
    D.registros.length + " registros. SHA-256: " + D.fuente.sha256 + ".");

  // Expuesto para verificación desde la consola del navegador.
  window.SDH = { agregar: agregar, filtrar: filtrar, grupos: function () { return grupos(filtrar(estado)); }, estado: function () { return estado; } };

  restaurar();
})();
