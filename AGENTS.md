# AGENTS.md — fonte única da verdade

## Objetivo
Dashboard executivo interativo do desafio Kaggle Playground Series S6E12
(Predicting Employee Attrition — People Analytics).
- Estética dark command center (referência visual):
  - fundo azul-marinho, destaques azul e ciano, brilho sutil;
  - cartões arredondados em grade, menu lateral e indicadores no topo;
  - gráficos de área e barras e medidores circulares;
  - o tema claro mantém o mesmo layout, com contraste legível.
- Botão manual escuro/claro, salvo em `localStorage`; abre no escuro por padrão.
- Responsivo (desktop e mobile).

## Evoluções obrigatórias
- Simulador de custo de turnover ("E se?").
- Comparador lado a lado entre dois grupos.
- "Leitura do recorte" dinâmica, com botão "Copiar resumo executivo".
- Alerta de amostra pequena.

## Estrutura
- `data/raw/` — dados originais (somente leitura).
- `data/processed/` — dados derivados.
- `scripts/` — preparação e verificação.
- `docs/` — site publicado.
- `.agents/skills/` — skills dos agentes.

## Deploy
Exclusivamente via GitHub Pages, publicando a pasta `docs/`.

## Qualidade e harness
- Hook simples antes do commit: bloquear CSV bruto e validar JSON.
- Revisão independente com Codex antes de publicar.
- CI no GitHub Actions.
- Após clonar: `git config core.hooksPath scripts`.

## Segurança
- Nunca commitar CSVs brutos de `data/raw/`.
- Não alterar arquivos de `data/raw/`.
- Usar o e-mail noreply do GitHub (configurado localmente no repositório).
- Só commitar ou publicar com autorização explícita.
