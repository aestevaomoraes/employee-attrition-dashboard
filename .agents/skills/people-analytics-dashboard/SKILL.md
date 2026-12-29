---
name: people-analytics-dashboard
description: Regras de negócio e qualidade do dashboard de attrition (Kaggle S6E12). Use ao criar ou revisar dados, telas ou textos do dashboard.
---

# Dashboard de People Analytics

## Amostra
- Exibir sempre o `n` do recorte atual.
- Mostrar alerta discreto se:
  - o recorte tiver `n < 500`; ou
  - um grupo selecionado ou comparado (uma opção de um filtro) representar
    menos de 2% da base, como a nota de desempenho 2.
- Recorte sem registros: informar, sem exibir taxa (evitar divisão por zero).

## Honestidade dos dados
Deixar visível na interface:
- Os resultados são associações, não causas.
- Base sintética do Kaggle S6E12 (`train.csv`, 699.689 registros).
- Valores do simulador são estimativas baseadas em premissas editáveis.

## Publicação de dados
- Nunca enviar CSVs brutos para `docs/`.
- Publicar apenas JSON agregado, menor que 1 MB, sem `NaN` nem `Infinity`.
- Gerar os dados com `python scripts/build_data.py`; não editar o JSON à mão.

## Evoluções executivas obrigatórias
- Simulador de custo de turnover ("E se?").
- Comparador lado a lado entre dois grupos.
- "Leitura do recorte" dinâmica, com botão "Copiar resumo executivo".

## Antes de concluir
- Conferir que os números da tela batem com o JSON.
- O resumo copiado deve incluir o recorte, o `n`, a taxa e a ressalva metodológica.
