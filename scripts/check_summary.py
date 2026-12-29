"""Checagem semântica do JSON publicado (roda no CI, sem o train.csv)."""

import json
import sys
from pathlib import Path

EXPECTED_ROWS = 699_689
DIMENSIONS = {"department": 8, "work_mode": 3, "overtime": 5, "income": 5, "performance": 4, "tenure": 5}
MEASURES = ["n", "attrition_count", "income_sum", "income_sum_attrition"]


def check(condition, message):
    if not condition:
        sys.exit(f"summary.json inválido: {message}")


def main():
    default = Path(__file__).resolve().parent.parent / "docs" / "data" / "summary.json"
    path = Path(sys.argv[1]) if len(sys.argv) > 1 else default
    data = json.loads(path.read_text(encoding="utf-8"))

    check(all(key in data for key in ("metadata", "filters", "cube_columns", "cube")), "falta seção obrigatória")
    meta, cube = data["metadata"], data["cube"]
    found = {f["id"]: len(f["options"]) for f in data["filters"]}
    check(list(found.items()) == list(DIMENSIONS.items()), f"dimensões inesperadas: {found}")
    check(data["cube_columns"] == [*DIMENSIONS, *MEASURES], "cube_columns não corresponde aos filtros")

    sizes = list(DIMENSIONS.values())
    keys = set()
    for row in cube:
        check(len(row) == len(sizes) + len(MEASURES) and all(type(v) is int for v in row), f"linha malformada: {row}")
        key, (n, left, income, income_left) = tuple(row[: len(sizes)]), row[len(sizes):]
        check(all(0 <= i < size for i, size in zip(key, sizes)), f"índice fora do filtro: {row}")
        check(key not in keys, f"combinação repetida: {key}")
        check(n > 0 and 0 <= left <= n and 0 <= income_left <= income, f"medidas incoerentes: {row}")
        keys.add(key)

    total = sum(row[len(sizes)] for row in cube)
    left = sum(row[len(sizes) + 1] for row in cube)
    check(total == EXPECTED_ROWS == meta["total_records"], f"soma de n = {total}")
    check(left == meta["attrition_count"], f"soma de saídas = {left}")
    check(abs(left / total - meta["attrition_rate"]) < 1e-6, f"taxa geral difere: {left / total:.6f}")
    print(f"OK  n = {total}, saídas = {left}, taxa = {left / total:.6f}, células = {len(cube)}")


if __name__ == "__main__":
    main()
