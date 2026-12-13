/* crimesciberneticos.com.br · cabeçalho, rodapé, tema e utilitários comuns */
(function () {
  "use strict";
  var SB_URL = "https://zagymopbovaerywcgosw.supabase.co/rest/v1/";
  var SB_KEY = "sb_publishable_cTmiDr95nbJAxyOpJZqJRQ_xUx0m6gK"; // chave publishable (leitura pública via RLS)
  // Base de jurisprudência: projeto próprio (LattesIA · crimesciberneticos), só a view pública jur_publico
  var JUR = { url: "https://ylmxtozwjeloizhjzhyh.supabase.co/rest/v1/", key: "sb_publishable_ZlAjuZfo3r1fZpbOO-6dww_5cz5YPBN" };
  var RADAR_PAINEL = "https://radarciber.osinthunters.com.br";

  var MODS = ["Golpe do PIX / falsa central", "Phishing / site falso", "Clonagem de WhatsApp / perfil falso", "Fraude bancária / conta laranja", "Golpe de investimento / cripto", "Marketplace / loja falsa", "Golpe do falso emprego / falso empréstimo", "Ransomware / extorsão digital", "Invasão de sistemas / dispositivos", "Vazamento / venda de dados", "SIM swap / sequestro de conta", "Deepfake / IA", "Sextorsão", "Exploração sexual infantil online", "Apostas ilegais / bets", "Lavagem com cripto", "Ameaça ou plano de ataque a escola", "Outros cibercrimes"];

  function slug(s) {
    return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  }
  function esc(v) {
    return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; });
  }
  function norm(s) { return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase(); }
  function fmtN(n) { return new Intl.NumberFormat("pt-BR").format(n || 0); }
  // Tesauro do vocabulário (data/palavras-chave.json): variante -> termo preferido
  function tesauro(voc) {
    var p = {}, vars = {};
    ((voc && voc.tesauro) || []).forEach(function (g) { vars[g.preferido] = g.variantes || []; (g.variantes || []).forEach(function (v) { p[v] = g.preferido; }); });
    return {
      pref: function (t) { return p[t] || t; },
      variantes: function (t) { return vars[t] || []; },
      temas: function (lista) { var out = []; (lista || []).forEach(function (t) { t = p[t] || t; if (out.indexOf(t) < 0) out.push(t); }); return out; }
    };
  }
  function plural(n, um, varios) { return fmtN(n) + " " + (Number(n) === 1 ? um : varios); }
  function fmtD(d) { if (!d) return ""; var p = String(d).slice(0, 10).split("-"); return p[2] + "/" + p[1] + "/" + p[0]; }
  function fmtRS(e) {
    if (e >= 1e9) return "R$ " + (e / 1e9).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + " bi";
    if (e >= 1e6) return "R$ " + (e / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + " mi";
    return "R$ " + fmtN(Math.round(e));
  }
  async function sb(path, base) {
    base = base || { url: SB_URL, key: SB_KEY };
    var r = await fetch(base.url + path, { headers: { apikey: base.key, Accept: "application/json" }, cache: "no-store" });
    if (!r.ok) throw new Error("Supabase " + r.status);
    return r.json();
  }
  async function sbAll(table, query, base) {
    var out = [], step = 1000;
    for (var off = 0; ; off += step) {
      var page = await sb(table + "?" + query + "&limit=" + step + "&offset=" + off, base);
      out = out.concat(page);
      if (page.length < step) break;
    }
    return out;
  }
  // Casos do Radar Ciber, normalizados (cache de sessão por 10 min)
  async function casos() {
    var KEY = "cc-casos-v1";
    try {
      var c = JSON.parse(sessionStorage.getItem(KEY) || "null");
      if (c && Date.now() - c.t < 6e5) return c.d;
    } catch (e) {}
    var rows;
    try {
      rows = await sbAll("radar_casos", "select=codigo,data_fato,uf,municipio,titulo,resumo,tipo,orgao,operacao,presos,fonte,fonte_url,fonte_url2,dados&categoria=eq.ciber&order=data_fato.desc");
    } catch (err) {
      // Sem acesso ao Supabase (ex.: prévia isolada): usa a cópia local, se houver
      var snap = await json("data/casos-snapshot.json");
      rows = snap.casos;
      window.CC_SNAPSHOT = snap.gerado_em;
      aviso("Prévia com cópia do Radar de " + fmtD(snap.gerado_em) + ". No site publicado, os dados são lidos ao vivo.");
    }
    var d = rows.map(function (e) {
      var x = e.dados || {};
      return { id: e.codigo, data: e.data_fato, uf: (e.uf || "").trim(), mun: e.municipio || "", titulo: e.titulo, resumo: e.resumo, tipo: e.tipo, orgao: e.orgao, operacao: e.operacao, presos: e.presos, fonte: e.fonte, link: e.fonte_url, link2: e.fonte_url2 || "", mods: x.modalidades || [], vetor: x.vetor || "outro", alvo: x.alvo || "", prejuizo: x.prejuizo_rs, bloqueio: x.bloqueio_rs };
    });
    try { sessionStorage.setItem(KEY, JSON.stringify({ t: Date.now(), d: d })); } catch (e) {}
    return d;
  }
  // Jurisprudência: lê a view pública jur_publico (Supabase); se ainda não existir, usa data/ementas.json.
  // Devolve sempre o formato antigo (tese = 1ª tese) com o campo status.
  var JUR_STATUS = {
    ia_nao_revisado: { rot: "Mapeado por IA, sem revisão", cls: "ia" },
    conferido_na_fonte: { rot: "Conferido na fonte oficial", cls: "fonte" },
    revisado: { rot: "Revisado pela curadoria", cls: "rev" }
  };
  // Banco e arquivo são somados (o banco prevalece; dedup por id ou CNJ), para que nada gravado
  // em data/ementas.json antes de existir o .env.jur fique de fora.
  async function jur() {
    var banco = [], arq = [];
    try {
      banco = (await sbAll("jur_publico", "select=*&order=data_julgamento.desc.nullslast,id", JUR))
        .map(function (r) { r.tese = (r.teses || [])[0] || null; r._fonte = "banco"; return r; });
    } catch (err) {}
    try {
      arq = (await json("data/ementas.json"))
        .map(function (e) { e.status = e.status || "conferido_na_fonte"; e.teses = e.teses || (e.tese ? [e.tese] : []); e._fonte = "arquivo"; return e; });
    } catch (err) { if (!banco.length) throw err; }
    var ids = {}, cnjs = {};
    banco.forEach(function (r) { ids[r.id] = 1; if (r.numero_cnj) cnjs[r.numero_cnj] = 1; });
    var cnj = function (n) { var d = String(n || "").replace(/\D/g, ""); return d.length === 20 ? d : null; };
    var extra = arq.filter(function (e) { var c = cnj(e.numero); return !ids[e.id] && !(c && cnjs[c]); });
    if (!extra.length) return banco.length ? banco : arq;
    return banco.concat(extra).sort(function (x, y) {
      return String(y.data_julgamento || "").localeCompare(String(x.data_julgamento || "")) || String(x.id).localeCompare(String(y.id));
    });
  }
  // Tipo do link "Conferir no tribunal", deduzido do endereço
  var TIPOS_LINK = [
    [/consulta-processual|consultaprocessual|\/processo\/resumo|cpopg|andamento/i, "andamento", "Andamento no tribunal", "Página de andamento do processo, não o texto da decisão."],
    [/repercussao|tema\.asp|repetitiv/i, "tema", "Tema no tribunal", "Página do tema (repercussão geral ou repetitivo), com a tese fixada."],
    [/informativo|ementario|boletim|\/revista\//i, "informativo", "Informativo do tribunal", "Informativo, ementário ou boletim do tribunal com a síntese do julgado."],
    [/noticia|\/imprensa\//i, "noticia", "Notícia do tribunal", "Notícia publicada pelo tribunal sobre o julgamento."],
    [/\/sjur\d+/i, "inteiro_teor", "Decisão no tribunal", "Página da decisão no site do tribunal, com a ementa e o acesso ao inteiro teor."],
    [/pesquisar|\/search\/|cjsg\/resultado/i, "pesquisa", "Pesquisa no tribunal", "Página de pesquisa do tribunal; refaça a busca pelo número do processo."],
    [/acordao|getArquivo|inteiroTeor|gedcacheweb|\/jurisprudencia\/j\/|documento|\.pdf$/i, "inteiro_teor", "Inteiro teor no tribunal", "Documento da decisão no site do tribunal."]
  ];
  function tipoLink(url) {
    var u = String(url || "");
    for (var i = 0; i < TIPOS_LINK.length; i++) if (TIPOS_LINK[i][0].test(u)) return { id: TIPOS_LINK[i][1], rot: TIPOS_LINK[i][2], desc: TIPOS_LINK[i][3] };
    return { id: "outro", rot: "Conferir no tribunal", desc: "Página do tribunal." };
  }
  function selo(st) {
    var s = JUR_STATUS[st] || JUR_STATUS.ia_nao_revisado;
    return '<span class="selo selo-' + s.cls + '" title="' + esc(s.rot) + '">' + esc(s.rot) + "</span>";
  }
  async function json(path) {
    var r = await fetch(path, { cache: "no-store" });
    if (!r.ok) throw new Error(path + " " + r.status);
    return r.json();
  }
  function aviso(txt) {
    if (document.getElementById("cc-aviso")) return;
    var d = document.createElement("div");
    d.id = "cc-aviso";
    d.style.cssText = "background:#ffb39f;color:#0d1626;font:600 13px/1.4 Inter,system-ui,sans-serif;text-align:center;padding:7px 12px";
    d.textContent = txt;
    document.body.insertBefore(d, document.body.firstChild);
  }
  function diasAtras(n) { var d = new Date(); d.setDate(d.getDate() - n); return d.toISOString().slice(0, 10); }

  // Exportação do recorte filtrado (CSV ou JSON) com data, filtros, forma de citar e aviso de direitos (termos, seção 6)
  var AVISO_EXPORT = "© 2026 Emerson Wendt e Willian Wistuba. Todos os direitos reservados. Arquivo para estudo e pesquisa de quem o baixou: pode ser citado, mas não redistribuído nem usado comercialmente sem autorização. Não remova este aviso. Termos de uso: https://crimesciberneticos.com.br/termos";
  function hoje() { var d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  var MESES = ["jan.", "fev.", "mar.", "abr.", "maio", "jun.", "jul.", "ago.", "set.", "out.", "nov.", "dez."];
  function exportar(o) {
    // o: { base, arquivo, formato: "csv"|"json", colunas: [[chave, rótulo]], linhas: [{}], filtros: "texto" }
    var d = new Date(), quando = hoje();
    var cit = "WENDT, Emerson; WISTUBA, Willian. Crimes Cibernéticos: prevenção, radar e jurisprudência. " + o.base + ". Zenodo, 2026. DOI: https://doi.org/10.5281/zenodo.24867753. Recorte exportado de https://crimesciberneticos.com.br em " + d.getDate() + " " + MESES[d.getMonth()] + " " + d.getFullYear() + (o.filtros ? " (filtros: " + o.filtros + ")" : " (sem filtros)") + ".";
    var conteudo, tipo;
    if (o.formato === "json") {
      var regs = o.linhas.map(function (l) { var r = {}; o.colunas.forEach(function (c) { r[c[0]] = l[c[0]] == null ? null : l[c[0]]; }); return r; });
      conteudo = JSON.stringify({ fonte: "Crimes Cibernéticos (crimesciberneticos.com.br)", base: o.base, exportado_em: quando, filtros: o.filtros || "", total: regs.length, como_citar: cit, aviso: AVISO_EXPORT, registros: regs }, null, 2);
      tipo = "application/json";
    } else {
      var cel = function (v) { if (v == null) return ""; if (Array.isArray(v)) v = v.join(" | "); v = String(v).replace(/\r?\n+/g, " "); return /[";\n]/.test(v) || /^[=+\-@]/.test(v) ? '"' + (/^[=+\-@]/.test(v) ? "'" : "") + v.replace(/"/g, '""') + '"' : v; };
      var cab = [["Fonte", "Crimes Cibernéticos (crimesciberneticos.com.br)"], ["Base", o.base], ["Exportado em", quando], ["Filtros", o.filtros || "nenhum"], ["Registros", o.linhas.length], ["Como citar", cit], ["Aviso", AVISO_EXPORT]]
        .map(function (p) { return "# " + p[0] + ";" + cel(p[1]); });
      conteudo = "﻿" + cab.concat([""], [o.colunas.map(function (c) { return cel(c[1]); }).join(";")], o.linhas.map(function (l) { return o.colunas.map(function (c) { return cel(l[c[0]]); }).join(";"); })).join("\r\n") + "\r\n";
      tipo = "text/csv;charset=utf-8";
    }
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
    a.download = o.arquivo + "-" + quando + "." + (o.formato === "json" ? "json" : "csv");
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
  }
  // Link "Reportar erro": e-mail para sugestoes@ com o código do caso ou o número do processo
  function reportar(ref, contexto) {
    var assunto = "Reportar erro: " + ref;
    var corpo = "Referência: " + ref + "\nPágina: " + location.href + (contexto ? "\nItem: " + contexto : "") + "\n\nO que está errado (dado, link, classificação ou texto):\n\nCorreção sugerida e fonte, se houver:\n";
    return '<a class="reportar" href="mailto:sugestoes@crimesciberneticos.com.br?subject=' + encodeURIComponent(assunto) + "&body=" + encodeURIComponent(corpo) + '" title="Avisar a curadoria sobre um erro neste item">Reportar erro</a>';
  }

  var LOGO = '<svg width="34" height="34" viewBox="0 0 64 64" aria-hidden="true"><rect x="3" y="3" width="58" height="58" rx="14" fill="#16233a" stroke="#ff7a59" stroke-width="3"/><path d="M32 13 48 19v12c0 10-7 17-16 20-9-3-16-10-16-20V19z" fill="none" stroke="#f4f6fb" stroke-width="3.2" stroke-linejoin="round"/><path d="M25 31h14M25 37h9" stroke="#ff7a59" stroke-width="3.2" stroke-linecap="round"/><circle cx="41" cy="37" r="2.4" fill="#ff7a59"/></svg>';
  var PAGES = [["/", "Início"], ["/prevencao", "Prevenção"], ["/radar", "Radar"], ["/jurisprudencia", "Jurisprudência"], ["/protocolos", "Protocolos"], ["/boletim", "Boletim"], ["/artigos", "Artigos"], ["/cursos", "Cursos"], ["/livros", "Livros"], ["/sobre", "Sobre"]];

  function shell() {
    var here = "/" + location.pathname.split("/").pop().replace(/\.html$/, "").replace(/^index$/, "");
    var nav = PAGES.map(function (p) {
      var cur = p[0] === here ? ' aria-current="page"' : "";
      return '<a href="' + p[0] + '"' + cur + ">" + p[1] + "</a>";
    }).join("");
    var top = document.getElementById("topo");
    if (top) {
      top.className = "top";
      top.innerHTML = '<div class="wrap"><a class="brand" href="/">' + LOGO + '<span>Crimes Cibernéticos<small>prevenção · radar · jurisprudência</small></span></a>' +
        '<nav class="nav" id="nav" aria-label="Principal">' + nav + '</nav>' +
        '<button class="icon-btn menu-btn" id="menuBtn" aria-label="Abrir menu" aria-expanded="false" aria-controls="nav"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18M3 12h18M3 18h18"/></svg></button>' +
        '<button class="icon-btn" id="temaBtn" aria-label="Alternar tema claro/escuro"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg></button></div>';
      var menuBtn = document.getElementById("menuBtn"), navEl = document.getElementById("nav");
      var fechaMenu = function () { navEl.classList.remove("open"); menuBtn.setAttribute("aria-expanded", "false"); };
      menuBtn.addEventListener("click", function (ev) {
        ev.stopPropagation();
        var o = navEl.classList.toggle("open");
        this.setAttribute("aria-expanded", String(o));
      });
      document.addEventListener("click", function (ev) { if (navEl.classList.contains("open") && !navEl.contains(ev.target)) fechaMenu(); });
      document.addEventListener("keydown", function (ev) { if (ev.key === "Escape" && navEl.classList.contains("open")) { fechaMenu(); menuBtn.focus(); } });
      navEl.addEventListener("click", function (ev) { if (ev.target.closest("a")) fechaMenu(); });
      document.getElementById("temaBtn").addEventListener("click", function () {
        var cur = document.documentElement.getAttribute("data-theme");
        var dark = cur ? cur === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
        var nv = dark ? "light" : "dark";
        document.documentElement.setAttribute("data-theme", nv);
        try { localStorage.setItem("cc-tema", nv); } catch (e) {}
      });
    }
    var ft = document.getElementById("rodape");
    if (ft) {
      ft.className = "foot";
      ft.innerHTML = '<div class="wrap"><div class="cols">' +
        '<div><a class="brand" href="/" style="color:#fff">' + LOGO + '<span>Crimes Cibernéticos</span></a><p style="margin-top:12px;max-width:360px">Informação para a prevenção e jurisprudência sobre crimes cibernéticos e fraudes digitais no Brasil. Pesquisa em fontes abertas, sem caráter oficial.</p><p style="margin-top:8px;max-width:360px">Curadoria: <b style="color:#fff">Emerson Wendt</b> e <b style="color:#fff">Willian Wistuba</b> (<a href="' + RADAR_PAINEL + '" target="_blank" rel="noopener" style="display:inline;color:#ffb39f">Radar Ciber</a>).</p><a href="/boletim#inscrever" style="color:#ffb39f;font-weight:600">Receba o boletim semanal</a></div>' +
        '<div><h4>Conteúdo</h4><a href="/prevencao">Prevenção</a><a href="/radar">Radar de notícias</a><a href="/jurisprudencia">Jurisprudência</a><a href="/protocolos">Protocolos e guias</a><a href="/artigos">Artigos</a><a href="/cursos">Cursos</a><a href="/boletim">Boletim</a></div>' +
        '<div><h4>Ecossistema</h4><a href="/protocolos">Protocolos e guias</a><a href="' + RADAR_PAINEL + '" target="_blank" rel="noopener">Painel Radar Ciber Brasil</a><a href="https://osinthunters.com.br" target="_blank" rel="noopener">OsintHunters Brasil</a><a href="https://wbeduca.com.br/pt?utm_source=crimesciberneticos&utm_medium=referral&utm_campaign=site-crimesciberneticos" target="_blank" rel="noopener">WB Educação</a><a href="https://guiadeevidencias.com.br" target="_blank" rel="noopener">Guia de Evidências Digitais</a><a href="https://www.amazon.com.br/s?me=A10A53QBFDEVO4&marketplaceID=A2Q3Y263D00KWC" target="_blank" rel="noopener">Livros</a></div>' +
        '<div><h4>Projeto</h4><a href="/prevencao#vitima">Fui vítima: o que fazer</a><a href="/sobre">Sobre e método</a><a href="/sobre#correcoes">Correções</a><a href="/termos">Termos de uso</a><a href="/prevencao#denunciar">Onde denunciar</a></div>' +
        '</div><div class="legal">Os registros descrevem o que foi publicado por veículos e órgãos públicos e não implicam juízo sobre a culpa de ninguém. As ementas reproduzem decisões judiciais, que não são protegidas por direito autoral (Lei 9.610/1998, art. 8º, IV); confira sempre no tribunal. Este site não presta consultoria jurídica individual.</div></div>';
    }
  }
  try { var t = localStorage.getItem("cc-tema"); if (t) document.documentElement.setAttribute("data-theme", t); } catch (e) {}
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", shell); else shell();

  window.CC = { sb: sb, sbAll: sbAll, casos: casos, jur: jur, selo: selo, JUR_STATUS: JUR_STATUS, json: json, esc: esc, norm: norm, slug: slug, fmtN: fmtN, plural: plural, tesauro: tesauro, tipoLink: tipoLink, fmtD: fmtD, fmtRS: fmtRS, diasAtras: diasAtras, exportar: exportar, reportar: reportar, MODS: MODS, RADAR_PAINEL: RADAR_PAINEL };
})();
