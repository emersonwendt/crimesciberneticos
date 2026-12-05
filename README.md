# Crimes Cibernéticos: prevenção, radar de notícias e jurisprudência

Código e dados do site [crimesciberneticos.com.br](https://crimesciberneticos.com.br), dedicado à informação para a prevenção e à jurisprudência sobre crimes cibernéticos e fraudes digitais no Brasil.

Curadoria: **Emerson Wendt** (PPGD Universidade La Salle) e **Willian Wistuba** (Radar Ciber).

## O que o site reúne

- **Prevenção:** guias por tipo de golpe e crime digital, com os sinais de alerta, as medidas de proteção, os primeiros passos depois do fato e os canais de denúncia (`data/prevencao.json`).
- **Radar de notícias:** ações policiais e judiciais contra crimes cibernéticos noticiadas em fontes abertas, atualizadas diariamente, com mapa de calor por estado (número absoluto ou por milhão de habitantes). Os dados vêm da base do Radar Ciber e são lidos em tempo real; não fazem parte deste repositório.
- **Jurisprudência:** decisões do STF, do STJ e de tribunais estaduais e federais sobre competência, fraude eletrônica, invasão de dispositivo, prova digital e outros temas. Cada decisão traz um selo que informa se foi conferida na fonte oficial ou revisada pela curadoria. A base fica no Supabase (`supabase/001_jur_decisoes.sql`) e tem uma cópia inicial em `data/ementas.json`.
- **Boletim semanal:** edições aprovadas em `data/boletins/`.
- Artigos e pesquisas sobre cibercrime, cursos e livros da área.

## Estrutura

| Caminho | Conteúdo |
| --- | --- |
| `*.html` | As nove páginas do site |
| `assets/` | Estilos, scripts (`site.js`, `mapa.js`), ícones e imagem de prévia |
| `data/` | Guias, jurisprudência, boletins, vocabulário, malha simplificada das UFs (IBGE) e listas de artigos, cursos e livros |
| `supabase/` | Esquema e carga inicial da base de jurisprudência (PostgreSQL) |
| `vercel.json`, `robots.txt`, `sitemap.xml` | Hospedagem e indexação |

O site é estático (HTML, CSS e JavaScript, sem etapa de compilação) e está hospedado na Vercel.

## Fontes de dados

- Radar Ciber (ações policiais e judiciais noticiadas em fontes abertas).
- Portais oficiais de jurisprudência dos tribunais e informativos do STF e do STJ.
- IBGE: malha territorial das UFs e população do Censo 2022 (agregado 4709).

O site não tem caráter oficial. As notícias são descritas com linguagem condicional e presunção de inocência, sem nomes de investigados ou vítimas.

## Como citar

WENDT, Emerson; WISTUBA, Willian. **Crimes Cibernéticos: prevenção, radar de notícias e jurisprudência**. Versão 1.0.0. 2026. Código e dados. Disponível em: https://github.com/emersonwendt/crimesciberneticos. Acesso em: (data).

Os dados de citação estão em [`CITATION.cff`](CITATION.cff).

## Direitos

© 2026 Emerson Wendt e Willian Wistuba. Todos os direitos reservados. Veja [`COPYRIGHT.md`](COPYRIGHT.md).

Correções e sugestões: pela página [Sobre](https://crimesciberneticos.com.br/sobre#correcoes) do site.
