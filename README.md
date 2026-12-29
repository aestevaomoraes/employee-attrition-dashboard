# Attrition Command Center

Dashboard executivo de rotatividade de colaboradores (People Analytics), feito com HTML, CSS e JavaScript puros e publicado como site estático.

**[Abrir o dashboard publicado](https://aestevaomoraes.github.io/employee-attrition-dashboard/)** · [Competição no Kaggle (S6E12)](https://www.kaggle.com/competitions/playground-series-s6e12)

### [Employee Attrition Dashboard — People Analytics & Harness Engineering](https://github.com/aestevaomoraes/employee-attrition-dashboard)

**Python · JavaScript · HTML/CSS · GitHub Actions · GitHub Pages · Harness Engineering**

Executive **dark command center** dashboard (with manual dark/light mode saved in `localStorage`) analyzing **699,689 synthetic employee records** from Kaggle Playground Series S6E12 (Predicting Employee Attrition). Compacts the raw dataset into a **307 KB** aggregated JSON cube (`10,200` filter combinations) with zero `NaN`/`Infinity` values and strict non-causal, small-sample (`n < 500` / `< 2%`) guardrails. Built with layered **Harness Engineering** practices: `AGENTS.md` / `CLAUDE.md` + People Analytics `SKILL.md`, a deterministic `scripts/pre-commit` hook via `core.hooksPath` blocking raw data files and non-finite JSON tokens, and a GitHub Actions CI/CD workflow that audits the full git history before deploying to [GitHub Pages](https://aestevaomoraes.github.io/employee-attrition-dashboard/). Includes a **What-if turnover cost simulator**, a **side-by-side group comparator**, and a dynamic **"Leitura do recorte"** executive summary with one-click copy.

## Objetivo e contexto

Transformar a base do desafio **Kaggle Playground Series S6E12 (Predicting Employee Attrition)** em uma leitura que um gestor consiga explorar: onde a saída é maior, quanto ela custa e como dois grupos se comparam.

- Fonte: `train.csv`, com **699.689 registros sintéticos**.
- Taxa geral de saída: **17,8%** (124.487 registros).
- O foco é análise e comunicação; o projeto não treina um modelo preditivo.

## Principais achados

| Recorte | Taxa de saída |
|---|---|
| Hora extra semanal, do menor ao maior quintil (até 3,1 h → mais de 8,6 h) | **8,5% → 32,7%** |
| Modo de trabalho: remoto / híbrido / presencial | **11,3%** / 17,1% / **23,8%** |
| Salário mensal, do menor ao maior quintil | 20,8% → 14,8% |
| Tempo de empresa, do menor ao maior quintil (até 4,2 anos → mais de 9,5) | 20,1% → 15,2% |
| Avaliação de desempenho: nota 2 | **41,1%** ⚠ |

- Quem saiu tinha salário mensal médio de 6.541, contra 6.855 de quem ficou, em unidades da base (a moeda não é informada).
- ⚠ A nota 2 representa só **1,0% da base** (6.885 registros). O dashboard a sinaliza como amostra pequena.
- Entre os departamentos, a variação é pequena (17,3% a 18,6%).

## Evoluções executivas

1. **Simulador de custo de turnover ("E se?")**: escolha uma redução na taxa de saída (0 a 50%) e o custo de reposição (% do salário anual) para estimar saídas e custo evitados.
2. **Comparador lado a lado**: dois grupos, com tamanho, taxa de saída, retenção, salário médio e a diferença entre eles.
3. **Leitura do recorte**: texto que acompanha os filtros, com o botão **"Copiar resumo executivo"**.

O dashboard também tem filtros combináveis, tema escuro e claro (salvo no navegador), layout para celular e alerta de amostra pequena: recorte com menos de 500 registros ou opção com menos de 2% da base.

## Engenharia de harness

O projeto foi desenvolvido com um agente de código, dentro de regras escritas e verificações automáticas.

| Peça | Papel |
|---|---|
| [`AGENTS.md`](AGENTS.md) | Fonte única da verdade: objetivo, estrutura, qualidade e segurança. |
| [`CLAUDE.md`](CLAUDE.md) | Aponta para o `AGENTS.md`. |
| [`SKILL.md`](.agents/skills/people-analytics-dashboard/SKILL.md) | Regras de negócio: amostra, honestidade dos dados e publicação. |
| [`scripts/pre-commit`](scripts/pre-commit) | Hook determinístico, ativado por `core.hooksPath`. |
| [`validate.yml`](.github/workflows/validate.yml) | CI e deploy no GitHub Actions. |

**Hook antes do commit**

- Bloqueia o conteúdo de `data/raw/` e arquivos `.csv`, `.csv.gz`, `.zip`, `.7z` e `.parquet` em qualquer pasta.
- Valida os JSON de forma estrita: rejeita `NaN`, `Infinity` e números que estouram, como `1e999`.

**CI e deploy**

- Repete as regras do hook em todos os arquivos versionados.
- Procura dado bruto em todo o histórico, não só na versão atual.
- Confere a sintaxe dos scripts, o conteúdo do JSON publicado (dimensões, total de registros e taxa geral) e o limite de 1 MB.
- Publica `docs/` no GitHub Pages somente se a validação passar, em push na `main`.

O CI roda depois do push: ele impede a publicação do site, mas não desfaz um envio ao repositório. A primeira barreira contra dado bruto é o hook local.

**Dados**

[`scripts/build_data.py`](scripts/build_data.py) agrega o `train.csv` em um cubo JSON de medidas somáveis. As taxas são calculadas no navegador a partir das somas, sem média de médias. O script confere totais, taxa geral e tamanho antes de gravar.

## Como rodar localmente

```bash
python -m http.server --directory docs
```

Acesse <http://localhost:8000>. Os dados agregados já estão no repositório.

Depois de clonar, ative o hook:

```bash
git config core.hooksPath scripts
```

Para regenerar os dados, baixe o `train.csv` na página da competição, coloque em `data/raw/` (a pasta é ignorada pelo git) e rode:

```bash
python scripts/build_data.py
```

Para publicar, em **Settings → Pages**, selecione **GitHub Actions** como origem.

## Aviso metodológico

A base é **sintética**. Os resultados mostram **associações, não relações de causa e efeito**: não se pode concluir, por exemplo, que reduzir a hora extra reduziria a saída. Os valores do simulador são estimativas baseadas em premissas editáveis, e não uma previsão. A base não informa a moeda nem o período das saídas.
