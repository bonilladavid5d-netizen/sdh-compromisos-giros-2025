/* Tablero de compromisos y giros · Bogotá, cierre 2025.
 * Lee window.DATOS (generado por scripts/construir_datos.py) y calcula todo en
 * el navegador: suma importes de la selección y luego divide.
 */
(function () {
  "use strict";

  var D = window.DATOS;
  var R = D.registros;
  var TODOS = "";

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
  function cop(n) { return miles(n) + " COP"; }
  function pct(x) { return x === null ? "No aplica" : dec(x * 100, 2) + " %"; }
  function pp(x) { return x === null ? "No aplica" : dec(x, 2) + " pp"; }
  function millones(n) { return n === 0 ? "0 COP" : miles(Math.round(n / 1e6)) + " millones COP"; }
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

  // ---------- Estado (sincronizado con la URL) ----------
  var estado = { sector: TODOS, entidad: TODOS, tipo: TODOS, orden: "cop" };

  function leerHash() {
    var p = new URLSearchParams(location.hash.replace(/^#/, ""));
    var e = { sector: p.get("sector") || TODOS, entidad: p.get("entidad") || TODOS, tipo: p.get("tipo") || TODOS, orden: p.get("orden") === "pp" ? "pp" : "cop" };
    if (e.sector && sectores.indexOf(e.sector) < 0) e.sector = TODOS;
    if (e.tipo && tipos.indexOf(e.tipo) < 0) e.tipo = TODOS;
    if (e.entidad && !entidades[e.entidad]) e.entidad = TODOS;
    if (e.entidad) e.sector = entidades[e.entidad].sector;
    return e;
  }
  function escribirHash() {
    var p = new URLSearchParams();
    if (estado.sector) p.set("sector", estado.sector);
    if (estado.entidad) p.set("entidad", estado.entidad);
    if (estado.tipo) p.set("tipo", estado.tipo);
    if (estado.orden !== "cop") p.set("orden", estado.orden);
    var h = p.toString();
    var url = location.pathname + location.search + (h ? "#" + h : "");
    history.replaceState(null, "", url);
  }
  function fijar(cambios) {
    Object.keys(cambios).forEach(function (k) { estado[k] = cambios[k]; });
    if (cambios.hasOwnProperty("sector") && !cambios.hasOwnProperty("entidad") && estado.entidad &&
        entidades[estado.entidad].sector !== estado.sector) {
      estado.entidad = TODOS;
    }
    if (estado.entidad) estado.sector = entidades[estado.entidad].sector;
    escribirHash();
    pintar();
  }

  // ---------- Elementos ----------
  var $ = function (id) { return document.getElementById(id); };
  var selSector = $("f-sector"), selEntidad = $("f-entidad"), selTipo = $("f-tipo");
  var tooltip = $("tooltip");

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
    opciones(selEntidad, ents.map(function (e) { return { valor: e.codigo, texto: e.codigo + " · " + e.nombre }; }), estado.entidad,
      estado.sector ? "Todas las entidades del sector" : "Todas las entidades");
    opciones(selTipo, tipos.map(function (t) { return { valor: t, texto: t }; }), estado.tipo, "Todos los tipos de gasto");
    document.querySelectorAll(".segmentado button").forEach(function (b) {
      b.setAttribute("aria-checked", String(b.dataset.orden === estado.orden));
    });
  }

  function pintarRuta() {
    var nav = $("ruta");
    nav.innerHTML = "";
    var pasos = [{ texto: "Todos los sectores", cambio: { sector: TODOS, entidad: TODOS } }];
    if (estado.sector) pasos.push({ texto: estado.sector, cambio: { entidad: TODOS } });
    if (estado.entidad) pasos.push({ texto: entidades[estado.entidad].codigo + " · " + entidades[estado.entidad].nombre });
    pasos.forEach(function (p, i) {
      if (i) nav.appendChild(document.createTextNode(" › "));
      if (i < pasos.length - 1) {
        var b = document.createElement("button");
        b.type = "button"; b.textContent = p.texto;
        b.addEventListener("click", function () { fijar(p.cambio); });
        nav.appendChild(b);
      } else {
        var s = document.createElement("span");
        s.className = "actual"; s.textContent = p.texto;
        nav.appendChild(s);
      }
    });
    if (estado.tipo) nav.appendChild(document.createTextNode(" · " + estado.tipo));
  }

  function texto(id, t) { $(id).textContent = t; }
  function html(id, h) { $(id).innerHTML = h; }

  function pintarTarjetas(filas, a) {
    if (!filas.length) {
      ["t-dif", "t-disp", "t-tasa-c", "t-tasa-g", "t-brecha"].forEach(function (id) { texto(id, "Sin resultados"); });
      ["t-dif-exacto", "t-dif-part", "t-disp-exacto", "t-disp-var", "t-comp-exacto", "t-giros-exacto"].forEach(function (id) { texto(id, ""); });
      texto("t-dif-part", "Ninguna fila cumple los filtros elegidos.");
      return;
    }
    html("t-dif", cifraGrande(a.dif));
    texto("t-dif-exacto", cop(a.dif));
    // Participaciones con el mismo filtro de tipo de gasto.
    var base = agregar(filtrar({ tipo: estado.tipo }));
    var partes = [];
    if (estado.sector || estado.entidad) {
      partes.push(pct(base.dif ? a.dif / base.dif : null) + " del total" + (estado.tipo ? " de " + estado.tipo.toLowerCase() : ""));
    }
    if (estado.entidad) {
      var sec = agregar(filtrar({ sector: estado.sector, tipo: estado.tipo }));
      partes.push(pct(sec.dif ? a.dif / sec.dif : null) + " de " + estado.sector);
    }
    texto("t-dif-part", partes.length ? partes.join(" · ") : "Total de " + a.filas + " filas del Excel");

    html("t-disp", cifraGrande(a.disponible));
    texto("t-disp-exacto", cop(a.disponible));
    texto("t-disp-var", "Disponible − inicial: " + cop(a.disponible - a.inicial) + " (" + (a.var === null ? "No aplica" : dec(a.var * 100, 2) + " %") + ")");
    texto("t-tasa-c", pct(a.tasaC));
    texto("t-comp-exacto", "Compromisos: " + cop(a.compromisos));
    texto("t-tasa-g", pct(a.tasaG));
    texto("t-giros-exacto", "Giros: " + cop(a.giros));
    texto("t-brecha", pp(a.brecha));
  }

  function grupos(filas) {
    var nivel, clave, nombre;
    if (estado.entidad) {
      nivel = "tipo"; clave = function (f) { return f.tipo_gasto; }; nombre = function (k) { return k; };
    } else if (estado.sector) {
      nivel = "entidad"; clave = function (f) { return f.codigo; }; nombre = function (k) { return k + " · " + entidades[k].nombre; };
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

  function pintarGrafico(filas, total) {
    var ol = $("grafico");
    ol.innerHTML = "";
    var g = grupos(filas);
    var porNivel = { sector: "por sector", entidad: "por entidad de " + estado.sector, tipo: "por tipo de gasto · " + (estado.entidad ? entidades[estado.entidad].nombre : "") };
    var metrica = estado.orden === "pp" ? "Diferencia entre tasas de compromisos y giros" : "Compromisos − giros";
    texto("titulo-grafico", metrica + " " + porNivel[g.nivel]);
    texto("sub-grafico", estado.orden === "pp"
      ? "Puntos porcentuales sobre el disponible de cada grupo. Los grupos sin disponible aparecen al final como «No aplica»."
      : "Pesos corrientes (COP). Ordenado de mayor a menor." + (g.nivel !== "tipo" ? " Haz clic en una barra para ver su detalle." : ""));
    if (!filas.length) {
      var li = document.createElement("li"); li.className = "vacio"; li.textContent = "Sin resultados para esta combinación de filtros.";
      ol.appendChild(li); return;
    }
    var valor = function (a) { return estado.orden === "pp" ? a.brecha : a.dif; };
    var max = Math.max.apply(null, g.lista.map(function (a) { return Math.max(valor(a) || 0, 0); })) || 1;
    g.lista.forEach(function (a) {
      var li = document.createElement("li");
      var b = document.createElement("button");
      b.type = "button"; b.className = "barra";
      var v = valor(a);
      var etiqueta = estado.orden === "pp" ? pp(v) : millones(v);
      var ancho = v === null ? 0 : Math.max(v, 0) / max * 100;
      b.innerHTML = '<span class="nombre"></span><span class="pista"><span class="relleno"></span><span class="cifra"></span></span>';
      b.querySelector(".nombre").textContent = a.nombre;
      b.querySelector(".relleno").style.width = "calc(" + ancho.toFixed(3) + "% - " + (ancho ? "130px" : "0px") + " * " + (ancho / 100).toFixed(4) + ")";
      var cifra = b.querySelector(".cifra");
      cifra.textContent = etiqueta;
      if (v === null) cifra.classList.add("na");
      var info = [
        ["Compromisos − giros", cop(a.dif)],
        ["Participación en la vista", pct(total.dif ? a.dif / total.dif : null)],
        ["Disponible", cop(a.disponible)],
        ["Compromisos / disponible", pct(a.tasaC)],
        ["Giros / disponible", pct(a.tasaG)],
        ["Diferencia entre tasas", pp(a.brecha)]
      ];
      b.setAttribute("aria-label", a.nombre + ". " + info.map(function (x) { return x[0] + ": " + x[1]; }).join(". "));
      if (g.nivel === "tipo") {
        b.disabled = true;
      } else {
        b.addEventListener("click", function () {
          ocultarTooltip();
          fijar(g.nivel === "sector" ? { sector: a.clave, entidad: TODOS } : { entidad: a.clave });
        });
      }
      b.addEventListener("mousemove", function (ev) { mostrarTooltip(ev, a.nombre, info); });
      b.addEventListener("mouseleave", ocultarTooltip);
      li.appendChild(b);
      ol.appendChild(li);
    });
  }

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; });
  }

  function mostrarTooltip(ev, titulo, info) {
    tooltip.innerHTML = "<strong>" + esc(titulo) + "</strong>" + info.map(function (x) {
      return esc(x[0]) + ": <span>" + esc(x[1]) + "</span>";
    }).join("<br>");
    tooltip.hidden = false;
    var w = tooltip.offsetWidth, h = tooltip.offsetHeight;
    var x = Math.min(ev.clientX + 14, window.innerWidth - w - 8);
    var y = ev.clientY + 14 + h > window.innerHeight ? ev.clientY - h - 10 : ev.clientY + 14;
    tooltip.style.left = x + "px"; tooltip.style.top = y + "px";
  }
  function ocultarTooltip() { tooltip.hidden = true; }

  function celda(tr, t, clase) {
    var td = document.createElement("td");
    td.textContent = t;
    if (clase) td.className = clase;
    tr.appendChild(td);
  }

  function pintarTabla(filas, a) {
    var tbody = document.querySelector("#tabla tbody"), tfoot = document.querySelector("#tabla tfoot");
    tbody.innerHTML = ""; tfoot.innerHTML = "";
    if (!filas.length) {
      var tr = document.createElement("tr");
      var td = document.createElement("td"); td.colSpan = 10; td.className = "na"; td.textContent = "Sin resultados";
      tr.appendChild(td); tbody.appendChild(tr); return;
    }
    filas.slice().sort(function (x, y) {
      return (y.compromisos - y.giros) - (x.compromisos - x.giros) || x.fila_excel - y.fila_excel;
    }).forEach(function (f) {
      var tr = document.createElement("tr");
      var tc = f.disponible ? f.compromisos / f.disponible : null, tg = f.disponible ? f.giros / f.disponible : null;
      celda(tr, f.codigo + " · " + f.entidad);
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
    celda(tr2, "Total de la selección (" + a.filas + (a.filas === 1 ? " fila)" : " filas)"));
    celda(tr2, ""); celda(tr2, "");
    celda(tr2, miles(a.disponible), "num");
    celda(tr2, miles(a.compromisos), "num");
    celda(tr2, miles(a.giros), "num");
    celda(tr2, miles(a.dif), "num");
    celda(tr2, pct(a.tasaC), "num");
    celda(tr2, pct(a.tasaG), "num");
    celda(tr2, "", "num");
    tfoot.appendChild(tr2);
  }

  function pintar() {
    var filas = filtrar(estado);
    var a = agregar(filas);
    pintarFiltros();
    pintarRuta();
    pintarTarjetas(filas, a);
    pintarGrafico(filas, a);
    pintarTabla(filas, a);
  }

  // ---------- Eventos ----------
  selSector.addEventListener("change", function () { fijar({ sector: selSector.value, entidad: TODOS }); });
  selEntidad.addEventListener("change", function () { fijar({ entidad: selEntidad.value }); });
  selTipo.addEventListener("change", function () { fijar({ tipo: selTipo.value }); });
  $("restablecer").addEventListener("click", function () { fijar({ sector: TODOS, entidad: TODOS, tipo: TODOS, orden: "cop" }); });
  document.querySelectorAll(".segmentado button").forEach(function (b) {
    b.addEventListener("click", function () { fijar({ orden: b.dataset.orden }); });
  });
  window.addEventListener("hashchange", function () { estado = leerHash(); pintar(); });
  window.addEventListener("scroll", ocultarTooltip, { passive: true });

  // Pie de página con la fuente y las equivalencias.
  texto("equivalencias", D.equivalencias_rotulos.map(function (e) { return "«" + e.original + "» → «" + e.visible + "»"; }).join("; "));
  texto("fuente", "Fuente: " + D.fuente.archivo + ", hoja " + D.fuente.hoja + ", tabla " + D.fuente.tabla + " (" + D.fuente.rango + "), " +
    D.registros.length + " filas. SHA-256 del archivo: " + D.fuente.sha256 + ".");

  // Expuesto para verificación desde la consola del navegador.
  window.SDH = { agregar: agregar, filtrar: filtrar, grupos: function () { return grupos(filtrar(estado)); }, estado: function () { return estado; } };

  estado = leerHash();
  pintar();
})();
