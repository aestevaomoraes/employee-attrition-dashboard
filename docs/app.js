"use strict";

const $ = (id) => document.getElementById(id);
const SVG_NS = "http://www.w3.org/2000/svg";

const int = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });
const compact = new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 });
const one = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const pct = (x) => (x === null ? "–" : `${one.format(x * 100)}%`);
const decimal = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });
const money = (x) => (x === null ? "–" : int.format(x));
const pp = (x) => (x === null ? "–" : `${x > 0 ? "+" : x < 0 ? "−" : ""}${one.format(Math.abs(x) * 100)} p.p.`);

let data;          // summary.json
let columns;       // nome da coluna -> posição na linha do cubo
let overall;       // agregado sem filtros
let selected = {}; // id do filtro -> índice da opção

/* ---------- Agregação: só somas; razões calculadas no fim ---------- */

function aggregate(where) {
  const conditions = Object.entries(where).map(([id, option]) => [columns[id], option]);
  let n = 0, left = 0, income = 0, incomeLeft = 0;
  for (const row of data.cube) {
    if (conditions.some(([column, option]) => row[column] !== option)) continue;
    n += row[columns.n];
    left += row[columns.attrition_count];
    income += row[columns.income_sum];
    incomeLeft += row[columns.income_sum_attrition];
  }
  return {
    n, left, income, incomeLeft,
    rate: n ? left / n : null,
    retention: n ? 1 - left / n : null,
    salary: n ? income / n : null,
    salaryLeft: left ? incomeLeft / left : null,
    salaryStayed: n - left ? (income - incomeLeft) / (n - left) : null,
  };
}

const filterById = (id) => data.filters.find((f) => f.id === id);
const optionLabel = (id, index) => filterById(id).options[index].label;
const describe = (where) =>
  Object.entries(where).map(([id, i]) => `${filterById(id).label}: ${optionLabel(id, i)}`).join("; ") || "Toda a base";

/* Avisos de amostra: n do recorte < mínimo, ou opção selecionada < 2% da base. */
function warnings(where, result) {
  const { min_n: minN, min_group_share: minShare } = data.metadata.small_sample;
  if (!result.n) return ["Nenhum registro neste recorte: não há taxa para exibir."];
  const list = [];
  if (result.n < minN) list.push(`Amostra pequena: n = ${int.format(result.n)} (menos de ${int.format(minN)}). Leia com cautela.`);
  for (const [id, index] of Object.entries(where)) {
    const share = aggregate({ [id]: index }).n / overall.n;
    if (share < minShare) {
      list.push(`“${optionLabel(id, index)}” (${filterById(id).label.toLowerCase()}) representa só ${pct(share)} da base.`);
    }
  }
  return list;
}

/* ---------- DOM ---------- */

function el(tag, attrs = {}, ...children) {
  const node = tag.startsWith("svg:") ? document.createElementNS(SVG_NS, tag.slice(4)) : document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  node.append(...children);
  return node;
}

function setAlert(id, messages) {
  $(id).hidden = !messages.length;
  $(id).textContent = messages.length ? `⚠ ${messages.join(" ")}` : "";
}

function tooltip(target, text, onShow, onHide) {
  const tip = $("tooltip");
  const show = (x, y) => {
    tip.textContent = text;
    tip.hidden = false;
    const box = tip.getBoundingClientRect();
    tip.style.left = `${Math.max(8, Math.min(x + 12, innerWidth - box.width - 8))}px`;
    tip.style.top = `${Math.max(8, y - box.height - 12)}px`;
    if (onShow) onShow();
  };
  const hide = () => { tip.hidden = true; if (onHide) onHide(); };
  target.addEventListener("pointermove", (e) => show(e.clientX, e.clientY));
  target.addEventListener("pointerleave", hide);
  target.addEventListener("focus", () => {
    const box = target.getBoundingClientRect();
    show(box.left + box.width / 2, box.top + 24);
  });
  target.addEventListener("blur", hide);
}

/* ---------- KPIs ---------- */

function gauge(id, title, fraction, caption, color, reference) {
  const radius = 54, length = 2 * Math.PI * radius;
  const svg = el("svg:svg", { viewBox: "0 0 136 136", role: "img", "aria-label": `${title}: ${pct(fraction)}` });
  svg.append(el("svg:circle", { class: "gauge-track", cx: 68, cy: 68, r: radius }));
  if (fraction) {
    svg.append(el("svg:circle", {
      class: "gauge-value", cx: 68, cy: 68, r: radius, style: `stroke: var(${color})`,
      "stroke-dasharray": `${length * fraction} ${length}`, transform: "rotate(-90 68 68)",
    }));
  }
  if (reference !== undefined) {
    svg.append(el("svg:line", {
      class: "gauge-tick", x1: 68, x2: 68, y1: 6, y2: 22, transform: `rotate(${reference * 360} 68 68)`,
    }));
  }
  const text = el("svg:text", { class: "gauge-text", x: 68, y: 68 });
  text.textContent = pct(fraction);
  svg.append(text);
  $(id).replaceChildren(el("h2", {}, title), svg, el("p", { class: "muted small" }, caption));
}

function renderKpis(now) {
  const has = now.n > 0;
  gauge("g-retention", "Taxa de retenção", now.retention,
    has ? `${int.format(now.n - now.left)} permaneceram · traço: base` : "Sem registros", "--neon", overall.retention);
  gauge("g-attrition", "Taxa de saída (attrition)", now.rate,
    has ? `${int.format(now.left)} saíram · ${pp(now.rate - overall.rate)} vs. base` : "Sem registros", "--cyan", overall.rate);
  gauge("g-coverage", "Cobertura da base", now.n / overall.n,
    `n = ${int.format(now.n)} de ${int.format(overall.n)}`, "--a");
  $("s-salary").replaceChildren(
    el("h2", {}, "Salário médio de quem saiu"),
    el("p", { class: "big" }, money(now.salaryLeft)),
    el("p", { class: "muted small sub" }, `Mensal, em unidades da base. Quem ficou: ${money(now.salaryStayed)}.`),
  );
}

/* ---------- Gráficos ---------- */

/* Cada gráfico aplica todos os filtros, menos o da própria dimensão, e destaca a opção escolhida. */
function series(id) {
  const others = { ...selected };
  delete others[id];
  return filterById(id).options.map((option, index) => {
    const where = { ...others, [id]: index };
    const result = aggregate(where);
    return { label: option.label, index, ...result, warn: result.n ? warnings({ [id]: index }, result) : [] };
  });
}

const CHART_IDS = ["tenure", "overtime", "work_mode", "performance"];

const shortLabel = (label) =>
  label.replace(/^Até /, "≤ ").replace(/^Mais de (\S+) até (\S+)/, "$1–$2").replace(/^Mais de /, "> ");

const pointText = (p) =>
  p.n ? `${p.label}\nSaída: ${pct(p.rate)}\nn = ${int.format(p.n)}${p.warn.length ? "\n⚠ amostra pequena" : ""}`
      : `${p.label}\nSem registros`;

/* Grupos com alerta de amostra não definem a escala; se passarem dela, são cortados e marcados. */
const stepFor = (rate) => (rate <= 0.25 ? 0.05 : rate <= 0.5 ? 0.1 : 0.25);

function scaleFor(points) {
  const withData = points.filter((p) => p.n);
  const reliable = withData.filter((p) => !p.warn.length);
  const peak = Math.max(0.05, ...(reliable.length ? reliable : withData).map((p) => p.rate));
  return Math.min(1, Math.ceil(peak / stepFor(peak) - 1e-9) * stepFor(peak));
}

function frame(container, maxRate) {
  const width = Math.max(container.clientWidth, 260), height = 230;
  const m = { top: 20, right: 8, bottom: 30, left: 34 };
  const svg = el("svg:svg", { viewBox: `0 0 ${width} ${height}`, height, role: "group" });
  const plot = { x: m.left, y: m.top, w: width - m.left - m.right, h: height - m.top - m.bottom };
  const y = (rate) => plot.y + plot.h - (Math.min(rate, maxRate) / maxRate) * plot.h;
  const step = stepFor(maxRate);
  for (let tick = 0; tick <= maxRate + 1e-9; tick += step) {
    svg.append(el("svg:line", { class: "gridline", x1: plot.x, x2: plot.x + plot.w, y1: y(tick), y2: y(tick) }));
    const label = el("svg:text", { class: "axis-label", x: plot.x - 6, y: y(tick) + 4, "text-anchor": "end" });
    label.textContent = `${Math.round(tick * 100)}%`;
    svg.append(label);
  }
  return { svg, plot, y };
}

function addText(svg, cls, x, y, text, anchor = "middle") {
  const node = el("svg:text", { class: cls, x, y, "text-anchor": anchor });
  node.textContent = text;
  svg.append(node);
}

function barChart(id, points, maxRate) {
  const container = $(`c-${id}`);
  const { svg, plot, y } = frame(container, maxRate);
  const slot = plot.w / points.length, bar = Math.min(40, slot * 0.6), base = plot.y + plot.h;
  points.forEach((p, i) => {
    const cx = plot.x + slot * (i + 0.5);
    const dim = selected[id] !== undefined && selected[id] !== p.index;
    if (p.n) {
      const top = y(p.rate), r = Math.min(4, base - top), x = cx - bar / 2;
      svg.append(el("svg:path", {
        class: dim ? "bar dim" : "bar",
        d: `M${x} ${base}V${top + r}Q${x} ${top} ${x + r} ${top}H${x + bar - r}Q${x + bar} ${top} ${x + bar} ${top + r}V${base}Z`,
      }));
      if (p.rate > maxRate) {
        svg.append(el("svg:path", { class: "cut-mark", d: `M${x - 3} ${top + 13}l${bar + 6} -7` }));
      }
    }
    addText(svg, "value-label", cx, (p.n ? y(p.rate) : base) - 6, p.n ? `${pct(p.rate)}${p.warn.length ? " ⚠" : ""}` : "–");
    addText(svg, "axis-label", cx, base + 17, shortLabel(p.label));
    const hit = el("svg:rect", {
      class: "hit", x: cx - slot / 2, y: plot.y, width: slot, height: plot.h,
      tabindex: 0, role: "img", "aria-label": pointText(p),
    });
    tooltip(hit, pointText(p));
    svg.append(hit);
  });
  container.replaceChildren(svg);
}

/* Curva cúbica monótona: suave, sem criar picos que os dados não têm. */
function smoothPath(pts) {
  if (pts.length < 2) return "";
  const slopes = pts.slice(1).map((p, i) => (p[1] - pts[i][1]) / (p[0] - pts[i][0]));
  const tangent = pts.map((_, i) => {
    const a = slopes[i - 1] ?? slopes[i], b = slopes[i] ?? slopes[i - 1];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  return pts.slice(1).reduce((d, p, i) => {
    const q = pts[i], h = (p[0] - q[0]) / 3;
    return `${d}C${q[0] + h} ${q[1] + tangent[i] * h} ${p[0] - h} ${p[1] - tangent[i + 1] * h} ${p[0]} ${p[1]}`;
  }, `M${pts[0][0]} ${pts[0][1]}`);
}

function areaChart(id, points, maxRate) {
  const container = $(`c-${id}`);
  const { svg, plot, y } = frame(container, maxRate);
  const slot = plot.w / points.length, base = plot.y + plot.h;
  const x = (i) => plot.x + slot * (i + 0.5);

  const gradient = el("svg:linearGradient", { id: "area-fill", x1: 0, y1: 0, x2: 0, y2: 1 },
    el("svg:stop", { offset: "0%", style: "stop-color: var(--cyan); stop-opacity: .38" }),
    el("svg:stop", { offset: "100%", style: "stop-color: var(--cyan); stop-opacity: .02" }));
  svg.append(el("svg:defs", {}, gradient));

  // Faixas sem registros interrompem a área em vez de virar zero.
  const runs = [[]];
  points.forEach((p, i) => (p.n ? runs[runs.length - 1].push([x(i), y(p.rate)]) : runs.push([])));
  for (const run of runs.filter((r) => r.length > 1)) {
    const line = smoothPath(run);
    svg.append(el("svg:path", { d: `${line}L${run[run.length - 1][0]} ${base}L${run[0][0]} ${base}Z`, fill: "url(#area-fill)" }));
    svg.append(el("svg:path", { class: "area-line", d: line }));
  }

  const crosshair = el("svg:line", { class: "crosshair", y1: plot.y, y2: base, visibility: "hidden" });
  svg.append(crosshair);
  points.forEach((p, i) => {
    const dim = selected[id] !== undefined && selected[id] !== p.index;
    if (p.n) {
      const cls = `area-dot${dim ? " dim" : ""}${p.rate > maxRate ? " cut" : ""}`;
      svg.append(el("svg:circle", { class: cls, cx: x(i), cy: y(p.rate), r: selected[id] === p.index ? 7 : 4.5 }));
    }
    addText(svg, "value-label", x(i), (p.n ? y(p.rate) : base) - 11, p.n ? `${pct(p.rate)}${p.warn.length ? " ⚠" : ""}` : "–");
    addText(svg, "axis-label", x(i), base + 17, plot.w < 480 ? shortLabel(p.label).replace(" anos", "") : p.label);
    const hit = el("svg:rect", {
      class: "hit", x: x(i) - slot / 2, y: plot.y, width: slot, height: plot.h,
      tabindex: 0, role: "img", "aria-label": pointText(p),
    });
    tooltip(hit, pointText(p), () => {
      crosshair.setAttribute("x1", x(i));
      crosshair.setAttribute("x2", x(i));
      crosshair.setAttribute("visibility", "visible");
    }, () => crosshair.setAttribute("visibility", "hidden"));
    svg.append(hit);
  });
  container.replaceChildren(svg);
}

function table(caption, header, rows) {
  return el("table", {},
    el("caption", {}, caption),
    el("thead", {}, el("tr", {}, ...header.map((h) => el("th", { scope: "col" }, h)))),
    el("tbody", {}, ...rows.map((row) => el("tr", {}, ...row.map((c, i) => el(i ? "td" : "th", i ? {} : { scope: "row" }, c))))));
}

function renderCharts() {
  $("tooltip").hidden = true;
  const all = Object.fromEntries(CHART_IDS.map((id) => [id, series(id)]));
  const [area, ...bars] = CHART_IDS;
  const areaMax = scaleFor(all[area]);                      // escala própria
  // As barras dividem a mesma escala. Gráfico só com grupos pequenos usa a própria,
  // para não inflar o eixo dos demais.
  const reliable = bars.filter((id) => all[id].some((p) => p.n && !p.warn.length));
  const sharedMax = Math.max(...reliable.map((id) => scaleFor(all[id])));
  const ownScale = new Set(bars.filter((id) => !reliable.includes(id) && all[id].some((p) => p.n)));
  const maxOf = (id) => (id === area ? areaMax : reliable.includes(id) ? sharedMax : scaleFor(all[id]));

  areaChart(area, all[area], areaMax);
  for (const id of bars) barChart(id, all[id], maxOf(id));

  for (const id of CHART_IDS) {
    const max = maxOf(id);
    const notes = [selected[id] === undefined
      ? "Respeita os filtros atuais."
      : "Destaque na opção filtrada; as demais aparecem para comparação."];
    if (id === area) notes.push("Escala própria, a partir de zero.");
    if (ownScale.has(id)) notes.push("Escala própria: só há grupos com amostra pequena.");
    if (all[id].some((p) => p.n && p.rate > max)) notes.push("Valor cortado na escala: amostra pequena.");
    $(`note-${id}`).textContent = notes.join(" ");
  }
  $("chart-tables").replaceChildren(...CHART_IDS.map((id) =>
    table(filterById(id).label, ["Opção", "n", "Taxa de saída", "Alerta"],
      all[id].map((p) => [p.label, int.format(p.n), pct(p.rate),
        !p.n ? "Sem registros" : p.warn.length ? "⚠ Amostra pequena" : "–"]))));
}

/* ---------- Simulador ---------- */

function scenario(now) {
  const reduction = Number($("sim-reduction").value) / 100;
  const costPct = Number($("sim-cost").value) / 100;
  const total = now.incomeLeft * 12 * costPct;
  return { reduction, costPct, total, avoided: now.left * reduction, saved: total * reduction };
}

function renderSimulator(now) {
  const s = scenario(now);
  $("sim-reduction-out").textContent = `${Math.round(s.reduction * 100)}%`;
  const card = (label, value, full, highlight) =>
    el("div", { class: highlight ? "result highlight" : "result", title: full },
      el("strong", {}, value), el("span", {}, label));
  $("sim-results").replaceChildren(
    card("saídas evitadas", now.n ? int.format(s.avoided) : "–", `de ${int.format(now.left)} saídas`, true),
    card("custo evitado (unidades da base)", now.n ? compact.format(s.saved) : "–", int.format(s.saved), true),
    card("custo estimado hoje", now.n ? compact.format(s.total) : "–", int.format(s.total)),
    card("taxa de saída no cenário", pct(now.n ? now.rate * (1 - s.reduction) : null), `hoje: ${pct(now.rate)}`),
  );
}

/* ---------- Comparador ---------- */

function groupWhere(value) {
  const where = { ...selected };
  if (value) {
    const [id, index] = value.split(":");
    where[id] = Number(index);
  }
  return where;
}

function renderCompare() {
  const groups = ["a", "b"].map((key) => {
    const select = $(`cmp-${key}`);
    const where = groupWhere(select.value);
    const result = aggregate(where);
    return { key, name: select.selectedOptions[0].textContent, where, result };
  });
  const [a, b] = groups.map((g) => g.result);
  const diff = (get) => (get(a) === null || get(b) === null ? null : get(b) - get(a));
  const signed = (x, format) => (x === null ? "–" : `${x > 0 ? "+" : x < 0 ? "−" : ""}${format(Math.abs(x))}`);
  const rateCell = (g) => el("div", {}, pct(g.result.rate),
    el("div", { class: `rate-bar ${g.key}`, "aria-hidden": "true" }, el("i", { style: `width: ${(g.result.rate ?? 0) * 100}%` })));
  const head = (g) => el("span", {}, el("i", { class: `swatch ${g.key}`, "aria-hidden": "true" }), `Grupo ${g.key.toUpperCase()}`);

  $("cmp-table").replaceChildren(table("", ["Indicador", head(groups[0]), head(groups[1]), "B − A"], [
    ["n", int.format(a.n), int.format(b.n), signed(diff((r) => r.n), int.format)],
    ["Taxa de saída", rateCell(groups[0]), rateCell(groups[1]), pp(diff((r) => r.rate))],
    ["Retenção", pct(a.retention), pct(b.retention), pp(diff((r) => r.retention))],
    ["Salário médio", money(a.salary), money(b.salary), signed(diff((r) => r.salary), int.format)],
  ]));
  setAlert("cmp-alert", groups.flatMap((g) =>
    warnings(g.where, g.result).map((w) => `Grupo ${g.key.toUpperCase()}: ${w}`)));
}

/* ---------- Leitura do recorte ---------- */

function reading(now) {
  const scope = describe(selected);
  if (!now.n) return [`Recorte: ${scope}.`, "Não há registros com essa combinação (n = 0). Ajuste ou limpe os filtros."];
  const lines = [`Recorte: ${scope}. São ${int.format(now.n)} registros (${pct(now.n / overall.n)} da base).`];

  const gap = now.rate - overall.rate;
  const position = !Object.keys(selected).length ? "É a taxa geral da base."
    : Math.abs(gap) < 0.005 ? `Está em linha com a base (${pct(overall.rate)}).`
    : `Está ${one.format(Math.abs(gap) * 100)} p.p. ${gap > 0 ? "acima" : "abaixo"} da base (${pct(overall.rate)}).`;
  lines.push(`A taxa de saída é de ${pct(now.rate)} e a retenção, de ${pct(now.retention)}. ${position}`);

  if (now.salaryLeft !== null && now.salaryStayed !== null) {
    lines.push(`Salário médio mensal de quem saiu: ${money(now.salaryLeft)}; de quem ficou: ${money(now.salaryStayed)} (unidades da base).`);
  }

  // Maior diferença interna, ignorando grupos pequenos e dimensões já filtradas.
  let excluded = false;
  const spreads = CHART_IDS.filter((id) => selected[id] === undefined).map((id) => {
    const points = series(id);
    excluded ||= points.some((p) => p.n && p.warn.length);
    const valid = points.filter((p) => p.n && !p.warn.length).sort((x, y) => x.rate - y.rate);
    return valid.length > 1 ? { id, low: valid[0], high: valid[valid.length - 1] } : null;
  }).filter(Boolean).sort((x, y) => (y.high.rate - y.low.rate) - (x.high.rate - x.low.rate));
  if (spreads.length) {
    const { id, low, high } = spreads[0];
    const caveat = excluded ? ", desconsiderando grupos com amostra pequena" : "";
    lines.push(`Entre as dimensões exibidas${caveat}, a maior diferença está em ${filterById(id).label.toLowerCase()}: ` +
      `${pct(high.rate)} em “${high.label}” contra ${pct(low.rate)} em “${low.label}”.`);
  }
  return lines;
}

const DISCLAIMER = "Base sintética do Kaggle S6E12. São associações, não relações de causa e efeito.";

function renderReading(now) {
  const nodes = reading(now).map((line) => el("p", {}, line));
  const alerts = warnings(selected, now);
  if (alerts.length) nodes.push(el("p", { class: "alert" }, `⚠ ${alerts.join(" ")}`));
  nodes.push(el("p", { class: "muted small" }, DISCLAIMER));
  $("reading-text").replaceChildren(...nodes);
}

function summaryText() {
  const now = aggregate(selected);
  const s = scenario(now);
  const lines = ["RESUMO EXECUTIVO: ROTATIVIDADE", "", ...reading(now)];
  if (now.n) {
    lines.push(`Cenário “e se?”: reduzir a taxa de saída em ${Math.round(s.reduction * 100)}% evitaria cerca de ` +
      `${int.format(s.avoided)} saídas e ${int.format(s.saved)} em custo (unidades da base), ` +
      `com reposição a ${decimal.format(s.costPct * 100)}% do salário anual. ` +
      "A estimativa pressupõe que as saídas evitadas têm o mesmo custo médio das saídas observadas no recorte.");
  }
  lines.push(...warnings(selected, now).map((w) => `Atenção: ${w}`), "", DISCLAIMER);
  return lines.join("\n");
}

async function copySummary() {
  const text = summaryText(), fallback = $("copy-fallback"), button = $("copy-btn");
  try {
    await navigator.clipboard.writeText(text);
    fallback.hidden = true;
    button.textContent = "Copiado!";
    $("copy-status").textContent = "Resumo na área de transferência.";
    clearTimeout(copySummary.timer);
    copySummary.timer = setTimeout(resetCopy, 2500);
  } catch (error) {
    fallback.hidden = false;
    fallback.value = text;
    fallback.select();
    $("copy-status").textContent = "Não foi possível copiar. Use Ctrl+C no texto abaixo.";
  }
}

function resetCopy() {
  $("copy-btn").textContent = "Copiar resumo executivo";
  $("copy-status").textContent = "";
  $("copy-fallback").hidden = true;
}

/* ---------- Ciclo de atualização ---------- */

function render() {
  const now = aggregate(selected);
  $("sample-n").textContent = `n = ${int.format(now.n)}`;
  setAlert("alert", warnings(selected, now));
  renderKpis(now);
  renderCharts();
  renderSimulator(now);
  renderCompare();
  renderReading(now);
  resetCopy();
}

function buildControls() {
  for (const filter of data.filters) {
    const select = el("select", { id: `f-${filter.id}`, "data-filter": filter.id },
      el("option", { value: "" }, "Todos"),
      ...filter.options.map((o, i) => el("option", { value: i }, o.label)));
    select.addEventListener("change", () => {
      if (select.value === "") delete selected[filter.id];
      else selected[filter.id] = Number(select.value);
      render();
    });
    $("filters").append(el("label", { class: "field", for: select.id }, filter.label, select));
  }
  $("clear-btn").addEventListener("click", () => {
    selected = {};
    for (const select of document.querySelectorAll("[data-filter]")) select.value = "";
    render();
  });

  const defaults = { a: "overtime:0", b: `overtime:${filterById("overtime").options.length - 1}` };
  for (const key of ["a", "b"]) {
    const select = $(`cmp-${key}`);
    select.append(el("option", { value: "" }, "Recorte atual, sem condição extra"),
      ...data.filters.map((f) => el("optgroup", { label: f.label },
        ...f.options.map((o, i) => el("option", { value: `${f.id}:${i}` }, `${f.label}: ${o.label}`)))));
    select.value = defaults[key];
    select.addEventListener("change", renderCompare);
  }

  $("sim-reduction").addEventListener("input", () => { renderSimulator(aggregate(selected)); resetCopy(); });
  const range = $("sim-cost"), number = $("sim-cost-number");
  range.addEventListener("input", () => {
    range.value = Math.round(Number(range.value)); // arrastar sempre devolve inteiros
    number.value = range.value;
    renderSimulator(aggregate(selected));
    resetCopy();
  });
  number.addEventListener("input", () => {
    if (number.value === "") return;
    range.step = "any";
    range.value = number.value; // o range limita a 0–200
    renderSimulator(aggregate(selected));
    resetCopy();
  });
  number.addEventListener("change", () => { number.value = range.value; });
  $("copy-btn").addEventListener("click", copySummary);
}

/* ---------- Tema e menu (funcionam mesmo se os dados falharem) ---------- */

function setupShell() {
  const root = document.documentElement, button = $("theme-btn");
  const label = () => { button.textContent = root.dataset.theme === "light" ? "☾ Escuro" : "☀ Claro"; };
  button.addEventListener("click", () => {
    root.dataset.theme = root.dataset.theme === "light" ? "dark" : "light";
    try { localStorage.setItem("theme", root.dataset.theme); } catch (e) { /* sem armazenamento */ }
    label();
  });
  label();

  const sidebar = $("sidebar"), menu = $("menu-btn"), backdrop = $("backdrop");
  const toggle = (open) => {
    sidebar.classList.toggle("open", open);
    backdrop.hidden = !open;
    menu.setAttribute("aria-expanded", String(open));
  };
  menu.addEventListener("click", () => toggle(!sidebar.classList.contains("open")));
  backdrop.addEventListener("click", () => toggle(false));
  sidebar.addEventListener("click", (e) => { if (e.target.closest("a")) toggle(false); });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && sidebar.classList.contains("open")) { toggle(false); menu.focus(); }
  });
}

async function start() {
  setupShell();
  try {
    const response = await fetch("./data/summary.json");
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    data = await response.json();
    columns = Object.fromEntries(data.cube_columns.map((name, i) => [name, i]));
    overall = aggregate({});
    $("app").hidden = false; // antes do render: os gráficos medem a largura
    buildControls();
    render();
  } catch (error) {
    $("app").hidden = true;
    $("load-error").hidden = false;
    $("load-error").textContent = `Não foi possível carregar os dados (${error.message}). ` +
      "Para abrir localmente, rode “python -m http.server --directory docs” e acesse http://localhost:8000.";
    return;
  }
  let width = innerWidth, timer;
  addEventListener("resize", () => {
    if (innerWidth === width) return;
    width = innerWidth;
    clearTimeout(timer);
    timer = setTimeout(renderCharts, 120);
  });
}

start();
