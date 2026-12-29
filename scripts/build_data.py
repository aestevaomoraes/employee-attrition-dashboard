"""Agrega data/raw/train.csv em um cubo JSON para o dashboard (só biblioteca padrão).

Cada linha do cubo é uma combinação de filtros; os índices apontam para
filters[i].options. Todas as medidas são somáveis, então qualquer recorte é exato:
  taxa de saída          = attrition_count / n
  salário médio          = income_sum / n
  salário médio de quem saiu = income_sum_attrition / attrition_count
"""

import csv
import json
import sys
import statistics
from bisect import bisect_left
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "data" / "raw" / "train.csv"
OUTPUTS = [ROOT / "docs" / "data" / "summary.json", ROOT / "data" / "processed" / "summary.json"]

EXPECTED_ROWS = 699_689
MAX_BYTES = 1_000_000
MEASURES = ["n", "attrition_count", "income_sum", "income_sum_attrition"]

DEPARTMENTS = {
    "Engineering": "Engenharia",
    "Sales": "Vendas",
    "Customer Support": "Suporte ao cliente",
    "Operations": "Operações",
    "Marketing": "Marketing",
    "Finance": "Finanças",
    "Research & Development": "Pesquisa e desenvolvimento",
    "Human Resources": "Recursos humanos",
}
WORK_MODES = {"Onsite": "Presencial", "Hybrid": "Híbrido", "Remote": "Remoto"}
RATINGS = {"2": "Nota 2", "3": "Nota 3", "4": "Nota 4", "5": "Nota 5"}


def br(number):
    """Formata número no padrão brasileiro (4909 -> 4.909; 3.1 -> 3,1)."""
    text = f"{number:,.0f}" if number == int(number) else f"{number:,.1f}"
    return text.translate(str.maketrans(",.", ".,"))


def quintiles(values, suffix=""):
    """Cortes por quintil; cada faixa inclui o limite superior."""
    edges = statistics.quantiles(values, n=5)
    edges = [round(e, 1) for e in edges]
    assert edges == sorted(set(edges)), f"quintis repetidos: {edges}"
    labels = [f"Até {br(edges[0])}{suffix}"]
    labels += [f"Mais de {br(a)} até {br(b)}{suffix}" for a, b in zip(edges, edges[1:])]
    labels.append(f"Mais de {br(edges[-1])}{suffix}")
    return edges, labels


def main():
    with SOURCE.open(newline="", encoding="utf-8-sig") as f:
        rows = [
            (r["department"], r["work_mode"], float(r["overtime_hours_per_week"]),
             int(r["monthly_income"]), r["performance_rating"],
             float(r["years_at_company"]), r["attrition"])
            for r in csv.DictReader(f)
        ]
    departments, modes, overtime, income, ratings, tenure, target = zip(*rows)
    assert set(target) == {"Yes", "No"}, f"valores inesperados no alvo: {set(target)}"
    source_rate = target.count("Yes") / len(target)

    filters, encoded = [], []

    def add_category(key, label, values, names):
        assert set(values) == set(names), f"categorias inesperadas em {key}: {set(values) ^ set(names)}"
        position = {raw: i for i, raw in enumerate(names)}
        filters.append({"id": key, "label": label,
                        "options": [{"value": raw, "label": text} for raw, text in names.items()]})
        encoded.append([position[v] for v in values])

    def add_band(key, label, values, suffix=""):
        edges, labels = quintiles(values, suffix)
        options = [{"value": f"q{i + 1}", "label": text,
                    "min_exclusive": edges[i - 1] if i else None,
                    "max_inclusive": edges[i] if i < len(edges) else None}
                   for i, text in enumerate(labels)]
        filters.append({"id": key, "label": label, "options": options})
        encoded.append([bisect_left(edges, v) for v in values])

    add_category("department", "Departamento", departments, DEPARTMENTS)
    add_category("work_mode", "Modo de trabalho", modes, WORK_MODES)
    add_band("overtime", "Hora extra semanal", overtime, " h")
    add_band("income", "Faixa salarial mensal", income)
    add_category("performance", "Avaliação de desempenho", ratings, RATINGS)
    add_band("tenure", "Tempo de empresa", tenure, " anos")

    cells = defaultdict(lambda: [0, 0, 0, 0])
    for key, salary, outcome in zip(zip(*encoded), income, target):
        cell = cells[key]
        cell[0] += 1
        cell[2] += salary
        if outcome == "Yes":
            cell[1] += 1
            cell[3] += salary

    summary = {
        "metadata": {
            "total_records": len(rows),
            "attrition_count": target.count("Yes"),
            "attrition_rate": round(source_rate, 6),
            "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            "source": "Kaggle Playground Series S6E12, train.csv",
            "methodology_note": (
                "Base sintética. Os resultados são associações, não relações causais. "
                "Hora extra, salário mensal e tempo de empresa em faixas por quintis; "
                "cada faixa inclui o limite superior. A base não informa a moeda."
            ),
            "small_sample": {"min_n": 500, "min_group_share": 0.02},
        },
        "filters": filters,
        "cube_columns": [f["id"] for f in filters] + MEASURES,
        "cube": [[*key, *cells[key]] for key in sorted(cells)],
    }
    payload = json.dumps(summary, ensure_ascii=False, allow_nan=False, separators=(",", ":"))
    data = payload.encode("utf-8")

    # Sanidade: verificada no conteúdo serializado, antes de gravar.
    parsed = json.loads(payload, parse_constant=lambda t: (_ for _ in ()).throw(ValueError(t)))
    base = len(filters)
    total_n = sum(row[base] for row in parsed["cube"])
    total_left = sum(row[base + 1] for row in parsed["cube"])
    difference = abs(total_left / total_n - source_rate)

    assert total_n == EXPECTED_ROWS, f"soma de n = {total_n}"
    print(f"OK  soma de n = {total_n:,}")
    assert difference < 0.0001 and abs(parsed["metadata"]["attrition_rate"] - source_rate) < 0.0001
    print(f"OK  taxa geral = {total_left / total_n:.6f} (train.csv {source_rate:.6f}, dif. {difference:.2e})")
    assert sum(row[base + 2] for row in parsed["cube"]) == sum(income), "soma de salários difere"
    print("OK  soma de salários igual à do train.csv")
    for i, item in enumerate(parsed["filters"]):
        expected = Counter(encoded[i])
        got = Counter()
        for row in parsed["cube"]:
            got[row[i]] += row[base]
        assert got == expected, f"totais por opção diferem em {item['id']}"
    print("OK  totais por opção de filtro conferem")
    print("OK  sem NaN/Infinity")
    assert len(data) < MAX_BYTES, f"arquivo com {len(data):,} bytes"
    print(f"OK  tamanho = {len(data):,} bytes (< {MAX_BYTES:,})")

    for output in OUTPUTS:
        output.parent.mkdir(parents=True, exist_ok=True)
        output.write_bytes(data)
        assert output.read_bytes() == data
        print(f"gravado: {output.relative_to(ROOT).as_posix()}")

    sizes = sorted(c[0] for c in cells.values())
    print(f"células no cubo: {len(sizes):,}; mediana de n por célula: {statistics.median(sizes):g}; "
          f"células com n < 500: {sum(s < 500 for s in sizes):,}")
    for item in filters:
        print(f"{item['label']}: " + " | ".join(o["label"] for o in item["options"]))


if __name__ == "__main__":
    if not __debug__:
        raise SystemExit("Não rode com -O: os asserts de sanidade seriam ignorados.")
    sys.stdout.reconfigure(encoding="utf-8")
    main()
