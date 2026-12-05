/* crimesciberneticos.com.br · mapa de calor das UFs (dados do Radar Ciber Brasil)
   Uso: CC.mapaCalor(elemento, { aoEscolher: fn(uf|null), linkUF: fn(uf) -> url, compacto: bool })
   devolve { atualizar(casos), marcar(uf) }. Contornos e população: data/mapa-ufs.json (IBGE). */
(function () {
  var C = window.CC;
  var GEO = null, NS = "http://www.w3.org/2000/svg";
  var REGIOES = { N: "Norte", NE: "Nordeste", SE: "Sudeste", S: "Sul", CO: "Centro-Oeste" };
  // Rótulos fora do contorno para UFs pequenas (posição no viewBox e ponto de ancoragem)
  var FORA = { RN: [748, 268], PB: [752, 296], PE: [752, 322], AL: [748, 350], SE: [738, 376], ES: [690, 560], RJ: [664, 612], DF: [530, 432] };
  var CLASSES = 5;

  function geo() { return GEO || (GEO = C.json("data/mapa-ufs.json")); }
  function el(tag, at) { var e = document.createElementNS(NS, tag); for (var k in at) e.setAttribute(k, at[k]); return e; }
  function fmt(v, taxa) { return taxa ? v.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : C.fmtN(v); }

  function quebras(vals) {
    var v = vals.filter(function (x) { return x > 0; }).sort(function (a, b) { return a - b; });
    if (!v.length) return { br: [], min: 0, max: 0 };
    var br = [];
    for (var i = 1; i < CLASSES; i++) {
      var q = v[Math.min(v.length - 1, Math.floor(i * v.length / CLASSES))];
      if (!br.length || q > br[br.length - 1]) br.push(q);
    }
    br = br.filter(function (b) { return b > v[0]; });
    return { br: br, min: v[0], max: v[v.length - 1] };
  }
  function classe(v, q) {
    if (!(v > 0)) return 0;
    var k = 1; q.br.forEach(function (b) { if (v >= b) k++; });
    return k;
  }

  C.mapaCalor = function (raiz, op) {
    op = op || {};
    raiz.classList.add("mapa");
    raiz.innerHTML =
      '<div class="mapa-topo"><div class="mapa-met" role="group" aria-label="Medida do mapa">' +
      '<button class="chip" type="button" data-m="n" aria-pressed="true">Número de casos</button>' +
      '<button class="chip" type="button" data-m="t" aria-pressed="false">Por milhão de habitantes</button></div></div>' +
      '<div class="mapa-corpo"><div class="mapa-svg"><div class="mapa-dica" hidden></div></div><div class="mapa-painel" aria-live="polite"></div></div>' +
      '<div class="mapa-leg" aria-hidden="true"></div>' +
      '<details class="mapa-tab"><summary>Ver em tabela (todas as UFs)</summary><div class="mapa-tab-c"></div></details>' +
      '<p class="mapa-fonte">Contornos e população: IBGE (malha das UFs e Censo 2022). Contagem: notícias do Radar Ciber Brasil no recorte escolhido, pela UF do fato. Mais notícias não quer dizer mais crimes: reflete também a atuação e a divulgação de polícias, Ministério Público e imprensa em cada estado.</p>';
    var caixa = raiz.querySelector(".mapa-svg"), painel = raiz.querySelector(".mapa-painel"), dica = raiz.querySelector(".mapa-dica");
    var met = "n", sel = null, dados = null, casosAt = [], svg = null, paths = {};

    raiz.querySelectorAll(".mapa-met .chip").forEach(function (b) {
      b.addEventListener("click", function () {
        met = b.dataset.m;
        raiz.querySelectorAll(".mapa-met .chip").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
        pintar();
      });
    });

    function montar(G) {
      svg = el("svg", { viewBox: G.viewBox, role: "group", "aria-label": "Mapa do Brasil por unidade da federação" });
      var gU = el("g", { class: "mapa-ufs" }), gR = el("g", { class: "mapa-rot", "aria-hidden": "true" });
      Object.keys(G.ufs).forEach(function (uf) {
        var u = G.ufs[uf], p = el("path", { d: u.d, tabindex: "0", role: "button", "data-uf": uf });
        p.addEventListener("click", function (ev) { ev.stopPropagation(); escolher(sel === uf ? null : uf); });
        p.addEventListener("keydown", function (ev) { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); escolher(sel === uf ? null : uf); } });
        p.addEventListener("pointerenter", function (ev) { if (ev.pointerType === "mouse") mostrarDica(uf, ev); });
        p.addEventListener("pointermove", function (ev) { if (ev.pointerType === "mouse") posDica(ev); });
        p.addEventListener("pointerleave", function () { dica.hidden = true; });
        p.addEventListener("focus", function () { p.parentNode.appendChild(p); });
        gU.appendChild(p); paths[uf] = p;
        var f = FORA[uf], x = f ? f[0] : u.cx, y = f ? f[1] : u.cy;
        if (f) gR.appendChild(el("line", { x1: u.cx, y1: u.cy, x2: x - (x > u.cx ? 14 : -14), y2: y - 4, class: "guia-rot" }));
        var t = el("text", { x: x, y: y, "text-anchor": "middle", class: f ? "fora" : "" }); t.textContent = uf; gR.appendChild(t);
      });
      svg.appendChild(gU); svg.appendChild(gR);
      caixa.insertBefore(svg, dica);
      svg.addEventListener("click", function () { if (sel) escolher(null); });
    }

    function contar(casos) {
      var G = dados, por = {};
      Object.keys(G.ufs).forEach(function (uf) { por[uf] = { n: 0, mods: {}, tipos: {} }; });
      casos.forEach(function (c) {
        var r = por[c.uf]; if (!r) return;
        r.n++;
        (c.mods || []).forEach(function (m) { if (m !== "Outros cibercrimes") r.mods[m] = (r.mods[m] || 0) + 1; });
        if (c.tipo) r.tipos[c.tipo] = (r.tipos[c.tipo] || 0) + 1;
      });
      Object.keys(por).forEach(function (uf) { por[uf].t = por[uf].n * 1e6 / G.ufs[uf].pop; });
      return por;
    }
    var POR = {}, Q = null;

    function pintar() {
      if (!svg) return;
      var taxa = met === "t";
      Q = quebras(Object.keys(POR).map(function (uf) { return taxa ? POR[uf].t : POR[uf].n; }));
      Object.keys(paths).forEach(function (uf) {
        var v = taxa ? POR[uf].t : POR[uf].n, p = paths[uf], u = dados.ufs[uf];
        p.setAttribute("class", "c" + classe(v, Q) + (sel === uf ? " sel" : ""));
        p.setAttribute("aria-label", u.nome + ": " + C.fmtN(POR[uf].n) + (POR[uf].n === 1 ? " notícia" : " notícias") + ", " + fmt(POR[uf].t, true) + " por milhão de habitantes");
        p.setAttribute("aria-pressed", String(sel === uf));
      });
      legenda(taxa); tabela(); detalhe();
    }

    function legenda(taxa) {
      var L = raiz.querySelector(".mapa-leg"), q = Q, ed = [q.min].concat(q.br).concat([q.max]), h = "";
      h += '<span class="mapa-leg-t">' + (taxa ? "Notícias por milhão de hab." : "Notícias") + "</span>";
      h += '<span class="mapa-leg-i"><i class="c0"></i>0</span>';
      for (var i = 0; i < ed.length - 1; i++) {
        var lo = ed[i], hi = ed[i + 1], ult = i === ed.length - 2;
        var txt = taxa ? fmt(lo, 1) + "–" + fmt(hi, 1) : (ult ? (lo === hi ? fmt(lo) : fmt(lo) + "–" + fmt(hi)) : (hi - 1 > lo ? fmt(lo) + "–" + fmt(hi - 1) : fmt(lo)));
        h += '<span class="mapa-leg-i"><i class="c' + (i + 1) + '"></i>' + txt + "</span>";
      }
      L.innerHTML = h;
    }

    function ordem() {
      var k = met === "t" ? "t" : "n";
      return Object.keys(POR).sort(function (a, b) { return POR[b][k] - POR[a][k] || POR[b].n - POR[a].n; });
    }
    function top(obj, n) { return Object.entries(obj).sort(function (a, b) { return b[1] - a[1]; }).slice(0, n); }
    var TIPOS = { prisao: "prisões", operacao: "operações", mandados: "mandados", denuncia: "denúncias", bloqueio: "bloqueios", derrubada: "derrubadas", outro: "outros" };

    function detalhe() {
      var tot = 0; Object.keys(POR).forEach(function (uf) { tot += POR[uf].n; });
      if (!sel) {
        var o = ordem().slice(0, 5), k = met === "t" ? "t" : "n";
        painel.innerHTML = '<div class="kicker">Brasil · recorte atual</div><b class="mapa-num">' + C.fmtN(tot) + '</b><span class="muted"> notícias</span>' +
          '<p class="mapa-sub">' + (met === "t" ? "UFs com mais notícias por milhão de habitantes" : "UFs com mais notícias") + "</p>" +
          '<ol class="rank">' + o.map(function (uf) {
            var max = POR[o[0]][k] || 1;
            return '<li><a href="#" data-uf="' + uf + '"><span>' + C.esc(dados.ufs[uf].nome) + "</span><b>" + fmt(POR[uf][k], met === "t") + '</b><span class="bar"><i style="width:' + (100 * POR[uf][k] / max) + '%"></i></span></a></li>';
          }).join("") + "</ol>" +
          '<p class="mapa-dica-txt">' + (matchMedia("(pointer:coarse)").matches ? "Toque" : "Clique") + " num estado para ver o detalhe.</p>";
        painel.querySelectorAll("a[data-uf]").forEach(function (a) { a.addEventListener("click", function (ev) { ev.preventDefault(); escolher(a.dataset.uf); }); });
        return;
      }
      var u = dados.ufs[sel], r = POR[sel], pos = ordem().indexOf(sel) + 1;
      var mods = top(r.mods, 4), tipos = top(r.tipos, 3);
      painel.innerHTML = '<div class="kicker">' + REGIOES[u.regiao] + " · " + sel + '</div><h3 class="mapa-uf">' + C.esc(u.nome) + "</h3>" +
        '<div class="mapa-kp"><div><b class="mapa-num">' + C.fmtN(r.n) + "</b><span>" + (r.n === 1 ? "notícia" : "notícias") + (tot ? " · " + fmt(100 * r.n / tot, true) + "% do total" : "") + "</span></div>" +
        "<div><b class=\"mapa-num\">" + fmt(r.t, true) + "</b><span>por milhão de habitantes</span></div></div>" +
        '<p class="mapa-sub">' + pos + "º lugar " + (met === "t" ? "na taxa" : "em número") + " · população " + C.fmtN(u.pop) + " (Censo 2022)</p>" +
        (mods.length ? '<p class="mapa-sub"><b>Modalidades mais frequentes</b></p><div class="tags">' + mods.map(function (m) { return '<span class="tag radar">' + C.esc(m[0]) + " · " + m[1] + "</span>"; }).join("") + "</div>" : "") +
        (tipos.length ? '<p class="mapa-sub">' + tipos.map(function (t) { return t[1] + " " + (TIPOS[t[0]] || t[0]); }).join(" · ") + "</p>" : "") +
        '<div class="acts" style="margin-top:12px">' + (op.linkUF ? '<a class="btn pri sm" href="' + op.linkUF(sel) + '">Ver as notícias de ' + sel + "</a>" : "") +
        '<button class="btn line sm" type="button" data-limpa>Voltar ao Brasil</button></div>';
      painel.querySelector("[data-limpa]").addEventListener("click", function () { escolher(null); });
    }

    function tabela() {
      var o = ordem(), tot = 0; o.forEach(function (uf) { tot += POR[uf].n; });
      raiz.querySelector(".mapa-tab-c").innerHTML = '<table class="mapa-tabela"><caption class="sr">Notícias por UF no recorte atual</caption><thead><tr><th scope="col">#</th><th scope="col">UF</th><th scope="col">Notícias</th><th scope="col">Por milhão de hab.</th><th scope="col">% do total</th></tr></thead><tbody>' +
        o.map(function (uf, i) {
          var r = POR[uf];
          return '<tr><td>' + (i + 1) + '</td><th scope="row"><a href="#" data-uf="' + uf + '">' + C.esc(dados.ufs[uf].nome) + " (" + uf + ")</a></th><td>" + C.fmtN(r.n) + "</td><td>" + fmt(r.t, true) + "</td><td>" + (tot ? fmt(100 * r.n / tot, true) : "0,0") + "</td></tr>";
        }).join("") + "</tbody></table>";
      raiz.querySelectorAll(".mapa-tab-c a[data-uf]").forEach(function (a) { a.addEventListener("click", function (ev) { ev.preventDefault(); escolher(a.dataset.uf); raiz.scrollIntoView({ behavior: "smooth", block: "start" }); }); });
    }

    function mostrarDica(uf, ev) {
      var r = POR[uf]; if (!r) return;
      dica.innerHTML = "<b>" + C.esc(dados.ufs[uf].nome) + "</b><br>" + C.fmtN(r.n) + (r.n === 1 ? " notícia" : " notícias") + " · " + fmt(r.t, true) + " por milhão de hab.";
      dica.hidden = false; posDica(ev);
    }
    function posDica(ev) {
      var b = caixa.getBoundingClientRect(), x = ev.clientX - b.left + 14, y = ev.clientY - b.top + 14;
      if (x + dica.offsetWidth > b.width) x = ev.clientX - b.left - dica.offsetWidth - 10;
      dica.style.left = x + "px"; dica.style.top = y + "px";
    }

    function escolher(uf, silencioso) {
      sel = uf; dica.hidden = true;
      if (uf && paths[uf]) paths[uf].parentNode.appendChild(paths[uf]);
      pintar();
      if (!silencioso && op.aoEscolher) op.aoEscolher(uf);
    }

    var pronto = geo().then(function (G) { dados = G; montar(G); });
    return {
      atualizar: function (casos) { casosAt = casos; return pronto.then(function () { POR = contar(casosAt); pintar(); }); },
      marcar: function (uf) { return pronto.then(function () { escolher(uf || null, true); }); }
    };
  };
})();
