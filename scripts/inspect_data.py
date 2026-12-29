"""Raio-x de data/raw/train.csv e test.csv (somente leitura, sem dependências)."""

import csv
import statistics
import sys
from collections import Counter
from pathlib import Path

RAW = Path(__file__).resolve().parent.parent / "data" / "raw"
TARGET = "attrition"
NULLS = {"", "na", "n/a", "nan", "null", "none"}
# Numéricas resumidas em detalhe e usadas nos cortes por faixa.
BANDS = {
    "monthly_income": "faixa salarial",
    "years_at_company": "tempo de empresa",
    "overtime_hours_per_week": "hora extra semanal",
}


def is_null(value):
    return value is None or value.strip().lower() in NULLS


def load(path):
    """Lê o CSV por colunas; devolve (dicionário de colunas, linhas malformadas)."""
    with path.open(newline="", encoding="utf-8-sig") as f:
        reader = csv.reader(f)
        header = next(reader)
        columns = [[] for _ in header]
        bad = 0
        for row in reader:
            if len(row) != len(header):
                bad += 1
                continue
            for column, value in zip(columns, row):
                column.append(sys.intern(value))
    return dict(zip(header, columns)), bad


def infer_type(values):
    present = {v for v in values if not is_null(v)}
    if not present:
        return "vazia"
    if present <= {"True", "False"}:
        return "booleano"
    for name, cast in (("inteiro", int), ("decimal", float)):
        try:
            for v in present:
                cast(v)
            return name
        except ValueError:
            pass
    return "texto"


def rate_table(groups, target):
    """groups: rótulo do grupo de cada linha. Imprime volume e taxa de saída."""
    total, left = Counter(), Counter()
    for group, outcome in zip(groups, target):
        total[group] += 1
        left[group] += outcome == "Yes"
    return total, left


def print_rates(total, left, order):
    n = sum(total.values())
    for group in order:
        line = f"  {group:<28} {total[group]:>9,}  {total[group] / n:>6.1%}"
        if left is not None:
            line += f"   saída {left[group] / total[group]:>6.1%}"
        print(line)


def report(name):
    data, bad = load(RAW / name)
    rows = len(next(iter(data.values())))
    types = {col: infer_type(values) for col, values in data.items()}
    target = data.get(TARGET)

    print(f"\n{'=' * 70}\n{name}: {rows:,} linhas x {len(data)} colunas")
    print(f"Linhas malformadas (ignoradas): {bad}")
    ids = data.get("id")
    if ids:
        print(f"ids duplicados: {rows - len(set(ids))}")

    print(f"\n{'coluna':<30}{'tipo':<10}{'nulos':>8}{'distintos':>11}")
    for col, values in data.items():
        nulls = sum(map(is_null, values))
        print(f"{col:<30}{types[col]:<10}{nulls:>8,}{len(set(values)):>11,}")

    if target:
        print(f"\nAlvo ({TARGET}):")
        print_rates(Counter(target), None, sorted(set(target)))

    print("\nCategóricas (linhas, % do total, taxa de saída):")
    for col, values in data.items():
        if col == TARGET or types[col] not in ("texto", "booleano"):
            continue
        total, left = rate_table(values, target or values)
        print(f"\n {col}")
        print_rates(total, left if target else None, [g for g, _ in total.most_common()])

    print("\nNuméricas:")
    print(f"{'coluna':<30}{'mín':>9}{'p25':>9}{'mediana':>9}{'p75':>9}{'máx':>9}{'média':>10}")
    for col, values in data.items():
        if col == "id" or types[col] not in ("inteiro", "decimal"):
            continue
        nums = sorted(float(v) for v in values if not is_null(v))
        q1, q2, q3 = statistics.quantiles(nums, n=4)
        stats = (nums[0], q1, q2, q3, nums[-1])
        print(f"{col:<30}" + "".join(f"{x:>9g}" for x in stats) + f"{statistics.fmean(nums):>10.2f}")

    print("\nCortes por faixa (quintis) e por nível:")
    for col, label in BANDS.items():
        if col not in data:
            continue
        nums = [None if is_null(v) else float(v) for v in data[col]]
        edges = sorted(set(statistics.quantiles([x for x in nums if x is not None], n=5)))
        names = [f"até {edges[0]:g}"]
        names += [f"de {a:g} a {b:g}" for a, b in zip(edges, edges[1:])]
        names.append(f"acima de {edges[-1]:g}")
        groups = ["nulo" if x is None else names[sum(x > e for e in edges)] for x in nums]
        total, left = rate_table(groups, target or groups)
        print(f"\n {label} ({col})")
        print_rates(total, left if target else None, [g for g in names + ["nulo"] if total[g]])
    for col in ("job_level", "stock_option_level", "performance_rating"):
        if col in data:
            total, left = rate_table(data[col], target or data[col])
            print(f"\n {col}")
            print_rates(total, left if target else None, sorted(total))


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    for file_name in ("train.csv", "test.csv"):
        report(file_name)
