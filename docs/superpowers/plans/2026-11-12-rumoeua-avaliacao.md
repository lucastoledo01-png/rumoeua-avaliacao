# Avaliação de vistos RumoEUA: plano de implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development ou superpowers:executing-plans para implementar tarefa por tarefa. Os passos usam checkbox (`- [ ]`).

**Objetivo:** construir a avaliação de vistos RumoEUA. É um chat roteirizado com um relatório que se preenche ao vivo, e a pontuação de 7 vistos vem do VisaMatch.

**Arquitetura:**
- Front estático em JavaScript puro, com módulos ES e sem build.
- Os módulos puros (`scoring`, `mapping`, `results`, `validate`) não tocam no DOM e são testados no Node.
- Os módulos de interface (`chat`, `report`, `lead`, `app`) usam esses módulos puros.
- Um Express mínimo serve `public/` e recebe `POST /api/lead`.

**Stack:** Node ≥ 20, Express 4, `node:test`, HTML/CSS/JS, Google Fonts (Plus Jakarta Sans e JetBrains Mono).

**Spec:** `docs/superpowers/specs/2026-11-11-rumoeua-avaliacao-design.md`

## Restrições globais

- `package.json` tem `"type": "module"`. A única dependência de runtime é `express`. Não há dependências de desenvolvimento.
- Nomes dos vistos, sempre exatos: `'EB-2 NIW'`, `'EB-1A'`, `'O-1'`, `'L-1'`, `'E-2'`, `'H-1B'`, `'Family Based'`.
- Grupos: Green Card = EB-2 NIW, EB-1A, Family Based. Não imigratórios = O-1, L-1, E-2, H-1B.
- Ordem de desempate: EB-2 NIW, EB-1A, O-1, L-1, E-2, H-1B, Family Based.
- Strings exatas que o `calcScore` lê. Ficam como `value` das opções em `script.js`:
  - `grauFormacao`:
    - `'Doutorado'`
    - `'Mestrado'`
    - `'Bacharelado/Licenciatura concluído há mais de 5 anos'`
    - `'Bacharelado/Licenciatura concluído há menos de 5 anos'`
    - `'Tecnólogo com mais de 10 anos de experiência'`
    - `'Tecnólogo com menos de 10 anos de experiência'`
    - `'Superior incompleto com mais de 10 anos'`
    - `'Superior incompleto com menos de 10 anos'`
    - `'Sem formação acadêmica, mas com 10 anos de experiência'`
    - `'Sem formação acadêmica e sem 10 anos de experiência'`
  - `fundos`: `'Sim, tenho os fundos'`, `'Sim, mas prefiro parcelar'`, `'Talvez, preciso entender melhor'`, `'Não tenho disponibilidade'`
  - `posicao`: `'Fundador / Empreendedor'`, `'Sócio / Acionista'`, `'Executivo / Gerente'`, `'Funcionário com Conhecimento Especializado'`
  - `numFunc`: `'Mais de 50 funcionários'`, `'Entre 11 e 50 funcionários'`, `'Entre 5 e 10 funcionários'`, `'Menos de 5 funcionários'`
  - `faturamento`: `'Acima de R$ 5 milhões/ano'`, `'Entre R$ 2 e 5 milhões/ano'`, `'Entre R$ 1 e 2 milhões/ano'`, `'Menos de R$ 1 milhão/ano'`
  - `investimento`: `'Acima de US$ 100 mil'`, `'Entre US$ 51k e US$ 100k'`, `'Entre US$ 26k e US$ 50k'`, `'Menos de US$ 25k'`, `'Sem previsão de investimento'`
  - `profissao` (rótulo → valor):
    - Engenharia → `'Engenheiro'`
    - Medicina → `'Médico'`
    - Odontologia → `'Dentista'`
    - Veterinária → `'Veterinário'`
    - Direito → `'Advogado'`
    - Tecnologia → `'Desenvolvedor / TI'`
    - Aviação → `'Piloto'`
    - Dados e Finanças → `'Analista'`
    - Arquitetura → `'Arquiteto'`
    - Enfermagem → `'Enfermeiro'`
    - Marketing e Comunicação → `'Marketing'`
    - Gestão e Negócios → `'Gestão'`
    - Educação e Pesquisa → `'Educação'`
    - Artes, Esportes e Entretenimento → `'Artes'`
    - Outra → `'Outra'`
  - Valor parcial do EB-1A: `'Não possuo, mas posso obter'`
- Configuração: marca `RumoEUA`; guia `Lucas`; foto provisória `public/assets/guia.svg` (círculo azul-marinho com "L" em céu); `cta.whatsapp = ''`, e com valor vazio o botão fica oculto.
- Cores: papel `oklch(97% .012 85)`; painel `#081A33` / `#0D2547` / `#13325E` / linha `#1E4577`; destaque `#7CC4FF`.
- Cores dos selos: Perfil Forte `#4FD69C`, Perfil Moderado `#7CC4FF`, Perfil em Desenvolvimento `#F4B740`, Perfil Incompatível `#F0605D`.
- Curva de movimento: `cubic-bezier(.22,1,.36,1)`. Com `prefers-reduced-motion: reduce`, todas as animações são desligadas.
- Todo texto vindo do usuário (o nome) passa por `escapeHtml` antes de ir para `innerHTML`.
- Não usar textos, imagens nem logo da Full Stack Marketing.

## Foco de revisão

1. **Editar uma resposta muda a ramificação.** Exemplo: `n_empresa` passa de Sim para Não. As respostas das perguntas que ficaram escondidas devem sair do perfil e da pontuação, e o L-1 vira "não se aplica". Coberto na Tarefa 3, teste `ignora respostas de perguntas ocultas`.
2. **Nome com espaços, HTML ou muito longo.** Deve ser aparado, limitado a 60 caracteres e exibido escapado. Coberto na Tarefa 4, teste `interpolate escapa o nome`.
3. **"Nenhum" marcado junto com outras opções na múltipla escolha.** "Nenhum" é exclusivo. Coberto na Tarefa 3 (`nenhum anula os outros`) e na Tarefa 7 (interface).
4. **Nenhum visto aplicável ou todos negativos.** `top` vira `null`, o card mostra "Caminho em construção" e o radar desenha zeros sem quebrar. Coberto na Tarefa 4, teste `top nulo quando nenhum visto tem nota ≥ 0`.
5. **Telefone colado com `+55`, espaços ou traços, e duplo clique no envio.** Os dígitos são normalizados, o 55 do começo é removido, e o botão fica desabilitado enquanto envia. Coberto na Tarefa 5 (`normalizePhone`) e na Tarefa 9 (manual).

---

### Tarefa 1: base do projeto + `scoring.js`

**Arquivos:**
- Criar: `package.json`, `.gitignore` (`node_modules/`, `data/`), `public/js/scoring.js`, `test/scoring.test.js`

**Interfaces:**
- Produz: `calcScore(visto: string, p: object) → number` e `getClass(score: number, visto: string) → {label, partner}`.

- [ ] **Passo 1.** Criar o `package.json`:
  - `name: "rumoeua-avaliacao"`, `"type": "module"`, `engines.node: ">=20"`;
  - scripts `start: "node server/index.js"` e `test: "node --test"`;
  - dependência `express@^4.21.0`.

  Depois rodar `npm install`.
- [ ] **Passo 2.** Escrever `test/scoring.test.js`. Os valores esperados foram medidos no `scoring.js` original:

```js
const cases = [
  ['EB-2 NIW', {grauFormacao:'Mestrado',niw_cartas:'Sim',niw_artigos:'Sim',niw_premios:'Sim',hab_diploma:true,hab_10anos:true,profissao:'Engenheiro',fundos:'Sim, tenho os fundos'}, 95, 'Perfil Forte','liv'],
  ['EB-2 NIW', {grauFormacao:'Bacharelado/Licenciatura concluído há menos de 5 anos',profissao:'Arquiteto',fundos:'Não tenho disponibilidade'}, -90, 'Perfil Incompatível','phoenix'],
  ['EB-1A', {eb1_premios:'Sim',eb1_midia:'Sim',eb1_contrib:'Sim',eb1_assoc:'Não possuo, mas posso obter',eb1_salario:'Não possuo, mas posso obter',eb1_artigos:'Não'}, 36, 'Perfil Moderado','liv'],
  ['O-1', {o1_premios:'Sim',o1_midia:'Sim',o1_assoc:'Não',o1_salario:'Não',o1_artigos:'Não'}, 10, 'Perfil em Desenvolvimento','phoenix'],
  ['L-1', {posicao:'Sócio / Acionista',numFunc:'Entre 11 e 50 funcionários',faturamento:'Menos de R$ 1 milhão/ano'}, 35, 'Perfil em Desenvolvimento','phoenix'],
  ['E-2', {tratado:'Não',investimento:'Acima de US$ 100 mil'}, -10, 'Perfil Incompatível','phoenix'],
  ['E-2', {tratado:'Sim',investimento:'Entre US$ 51k e US$ 100k'}, 85, 'Perfil Forte','liv'],
  ['H-1B', {}, 80, 'Perfil Forte','liv'],
  ['Family Based', {}, 80, 'Perfil Forte','liv'],
];
// test('calcScore/getClass batem com o VisaMatch'): para cada caso, assert.equal(score) e assert.deepEqual(getClass) com {label, partner}
```

- [ ] **Passo 3.** Rodar `npm test`. Esperado: FALHA, porque o módulo não existe.
- [ ] **Passo 4.** Copiar `calcScore` e `getClass` sem alterar a lógica. Fonte: `gh api 'repos/developer-imigrareua/visamatchv2/contents/backend/src/agents/scoring.js?ref=e16b4ab' -q .content | base64 -d`. Trocar o `module.exports` por `export`, descartar `VISA_CRITERIA` e colocar no topo um comentário com a origem e o commit.
- [ ] **Passo 5.** Rodar `npm test`. Esperado: PASSA, 1 teste.
- [ ] **Passo 6.** Commit: `feat: base do projeto e scoring do VisaMatch`.

### Tarefa 2: roteiro (`script.js`)

**Arquivos:**
- Criar: `public/js/script.js`, `test/script.test.js`

**Interfaces:**
- Produz:
  - `BLOCKS: {id, title}[]`: perfil, reconhecimento, carreira, negocios, vinculos, nessa ordem.
  - `QUESTIONS: Question[]`, na ordem do chat. Formato de `Question`:
    - `id`, `block`, `type` (`'text'|'single'|'multi'`), `prompt` (HTML), `title` (rótulo curto do relatório);
    - `options?: {value, label, chip?, exclusive?}[]`;
    - `layout?: 'grid'`;
    - `placeholder?`, `minLength?`, `maxLength?`;
    - `showIf?: (answers) => boolean`;
    - `tiers?: true`, que marca as perguntas A/B/C/D do bloco 2.
  - `MESSAGES`:
    - `intro: string[]`;
    - `after: Record<questionId, string[]>`;
    - `blockDone: Record<blockId, string>`;
    - `dynamic: {firstBadge, fiveBadges, halfway, strongVisa}`;
    - `beforeLead: string[]`, `afterLead: string[]`.

  Os placeholders `{nome}`, `{visto}` e `{n}` são interpolados na Tarefa 4.
- O conteúdo segue a tabela da spec (§4): ids, perguntas e ramificações. `showIf` de `t_artes` e `t_exposicoes`: `a.profissao === 'Artes'`. `showIf` de `n_posicao`, `n_funcionarios` e `n_faturamento`: `a.n_empresa === 'sim'`. `showIf` de `n_investimento`: `a.n_tratado === 'sim'`.
- Os rótulos são escritos do zero, curtos e em português do Brasil, com o guia falando na primeira pessoa como Lucas. As perguntas de sim/não usam os valores `'sim'`, `'consigo'` e `'nao'`. Em `c_habilidades`, os valores são `'diploma'`, `'dez_anos'`, `'reconhecimento'` e `'nenhum'`, este com `exclusive: true`.

- [ ] **Passo 1.** Escrever `test/script.test.js`, com os testes:
  - `ids únicos`
  - `toda single/multi tem ≥2 opções e values únicos`
  - `perguntas tiers têm exatamente os values A,B,C,D`
  - `formacao, v_fundos, n_posicao, n_funcionarios, n_faturamento, n_investimento, profissao usam exatamente as strings das Restrições globais` (comparar `options.map(o => o.value)` com as listas)
  - `só Engenheiro, Médico, Dentista, Veterinário, Advogado, Desenvolvedor / TI, Piloto, Analista contêm palavra de bônus` (usar a lista de bônus do `calcScore`)
  - `todo bloco tem mensagem blockDone`
  - `total sem ramificações = 23; com empresa + tratado + artes = 29`
- [ ] **Passo 2.** Rodar `npm test`. Esperado: FALHA.
- [ ] **Passo 3.** Implementar `script.js`. Detalhes de layout e estrutura:
  - `layout: 'grid'` em `profissao` e `formacao`.
  - `MESSAGES.after` pode ficar vazio na maioria das perguntas, mas precisa existir para `nome`. A mensagem de `nome` inclui `<span data-onboarding></span>`, que dispara o onboarding.
- [ ] **Passo 4.** Rodar `npm test`. Esperado: PASSA.
- [ ] **Passo 5.** Commit: `feat: roteiro da avaliação`.

### Tarefa 3: mapeamento (`mapping.js`)

**Arquivos:**
- Criar: `public/js/mapping.js`, `test/mapping.test.js`

**Interfaces:**
- Consome: `QUESTIONS` (Tarefa 2).
- Produz:
  - `isVisible(q: Question, answers) → boolean`
  - `visibleQuestions(answers) → Question[]`
  - `buildProfile(answers) → p`, o objeto que o `calcScore` lê. Considera só as perguntas visíveis.
  - `isApplicable(visto, answers) → boolean`
  - `answers` é `Record<questionId, string | string[]>`.

- [ ] **Passo 1.** Escrever `test/mapping.test.js`, com os testes:
  - `tier A em t_premios` → `eb1_premios==='Sim'`, `o1_premios==='Sim'`, `niw_premios==='Sim'`
  - `tier B em t_assoc` → `eb1_assoc==='Não possuo, mas posso obter'`, `o1_assoc===undefined`, `hab_associacao===true`
  - `tier C em t_midia` → `eb1_midia` parcial, sem `o1_midia` e sem `niw_reportagens`
  - `tier D em t_salario` → `eb1_salario==='Não'`, `o1_salario==='Não'`, `hab_salario===undefined`
  - `o1_artes e o1_exposicoes nunca são preenchidos` (mesmo com `t_artes='A'` e `profissao='Artes'`)
  - `c_cartas 'consigo'` → `niw_cartas==='Sim'`
  - `c_licenca 'sim'` → `niw_licencas==='Sim'` e `hab_licenca===true`
  - `nenhum anula os outros`: `c_habilidades=['diploma','nenhum']` → nenhum `hab_diploma`/`hab_10anos`/`hab_reconhecimento`
  - `ignora respostas de perguntas ocultas`: `n_empresa='nao'` com `n_posicao` preenchido → `p.posicao===undefined` e `isApplicable('L-1')===false`
  - `isApplicable`: L-1 depende de `n_empresa==='sim'`; Family Based de `v_familia==='sim'`; H-1B de `v_oferta==='sim'`; os outros 4 sempre `true`
  - `formacao, profissao, v_fundos, n_tratado ('sim'→'Sim', 'nao'→'Não') e os campos de negócio passam o value direto`
- [ ] **Passo 2.** Rodar `npm test`. Esperado: FALHA.
- [ ] **Passo 3.** Implementar o `mapping.js`. Usar uma tabela declarativa `TIER_FIELDS = { t_premios: {eb1:'eb1_premios', o1:'o1_premios', niw:'niw_premios'}, … }`, com os campos exatamente como na tabela do bloco 2 da spec. `t_artes` e `t_exposicoes` têm só `eb1`. Os campos `hab_*` recebem `true`.
- [ ] **Passo 4.** Rodar `npm test`. Esperado: PASSA.
- [ ] **Passo 5.** Commit: `feat: mapeamento de respostas para o scoring`.

### Tarefa 4: resultados, badges, diagnóstico e texto (`results.js`, `text.js`)

**Arquivos:**
- Criar: `public/js/results.js`, `public/js/text.js`, `test/results.test.js`, `test/text.test.js`

**Interfaces:**
- Consome: `calcScore`, `getClass`, `buildProfile`, `isApplicable`.
- Produz:
  - `VISAS: {visto, group: 'greencard'|'nonimmigrant', title}[]`, na ordem de desempate. Os títulos estão na spec, §5.2.
  - `computeResults(answers) → {visas: VisaResult[], top: VisaResult|null}`. `VisaResult = {visto, group, title, raw, score, label, partner, applicable}`, com `score = clamp(raw, 0, 100)`. Quando o visto não se aplica: `score = 0`, `label = 'Não se aplica'`, `partner = null`.
  - `scoreDeltas(prev: VisaResult[], next: VisaResult[]) → {visto, delta}[]`: só deltas positivos de `score`, do maior para o menor, no máximo 2.
  - `BADGES: {id, icon, name, blurb, group}[]`, 22 itens, ids da spec §5.4 em kebab-case.
  - `unlockedBadges(answers, results) → string[]`.
  - `computeDiagnosis(answers, results) → {fortes, lacunas, podeObter, alertas}`, cada um um `string[]` com até 5 itens.
  - Em `text.js`: `escapeHtml(s) → string`, `firstName(nome) → string` e `interpolate(tpl, vars) → string`. `interpolate` escapa todos os valores de `vars`.

- [ ] **Passo 1.** Escrever `test/results.test.js`, com os testes:
  - `perfil NIW forte vira top EB-2 NIW` (`formacao='Mestrado'`, `profissao='Engenheiro'`, `v_fundos='Sim, tenho os fundos'`, `t_premios/t_artigos='B'`, `c_cartas='sim'`) → `top.visto==='EB-2 NIW'` e `top.label==='Perfil Forte'`
  - `H-1B sem oferta não se aplica e não vira top, mesmo com raw 80`
  - `desempate segue a ordem` (dois vistos com o mesmo `raw`)
  - `top nulo quando nenhum visto tem nota ≥ 0`
  - `score fica entre 0 e 100`
  - `scoreDeltas devolve só positivos, máx 2, ordenados`
  - Badges:
    - `badge mestre com formacao Mestrado`;
    - `badge na-midia com t_midia A ou B`;
    - `badge multiplos-caminhos com 3+ vistos ≥40`;
    - `badge talento-extraordinario com EB-1A raw ≥50`.
  - Alertas:
    - `alerta de graduação <5 anos`;
    - `alerta E-2 sem tratado`;
    - `alerta EB-1A com <3 critérios A`;
    - `alerta de fundos indisponíveis`.
  - `fortes lista respostas A/sim, podeObter lista C/consigo, lacunas lista D/nao relevantes ao top, todas ≤5`
- [ ] **Passo 2.** Escrever `test/text.test.js`, com os testes:
  - `interpolate escapa o nome`: `interpolate('Oi, {nome}', {nome:'<b>Ana</b>'})` não contém `<b>`
  - `firstName apara e pega a 1ª palavra`
- [ ] **Passo 3.** Rodar `npm test`. Esperado: FALHA.
- [ ] **Passo 4.** Implementar `results.js` e `text.js`.
  - A relevância para "fortes" e "lacunas" vem de um mapa visto → ids de perguntas que pesam nele:
    - NIW: `formacao`, `c_*`, e os `t_*` que têm campo NIW;
    - EB-1A e O-1: `t_*`;
    - L-1: `n_*` de empresa;
    - E-2: `n_tratado`, `n_investimento`.
  - Os textos dos alertas estão na spec, §5.5.
- [ ] **Passo 5.** Rodar `npm test`. Esperado: PASSA.
- [ ] **Passo 6.** Commit: `feat: resultados, badges e diagnóstico`.

### Tarefa 5: validação e servidor de lead

**Arquivos:**
- Criar: `public/js/validate.js`, `server/index.js`, `server/leadStore.js`, `test/validate.test.js`, `test/server.test.js`

**Interfaces:**
- Produz:
  - `normalizePhone(raw, country: 'BR'|'US') → string`: só dígitos; remove o `55` inicial no BR quando sobram 12–13 dígitos, e o `1` inicial no US quando sobram 11.
  - `isValidPhone(digits, country) → boolean`. BR: 10–11 dígitos, DDD de 11 a 99, nem todos iguais, e com 11 dígitos o 3º é `9`. US: 10 dígitos.
  - `maskPhone(digits, country) → string`. BR: `(XX) XXXXX-XXXX`. US: `(XXX) XXX-XXXX`.
  - `isValidEmail(s) → boolean`, com a regex `^[^\s@]+@[^\s@]+\.[^\s@]+$`.
  - `createApp({ saveLead }) → express app`.
  - `saveLead(lead) → Promise<void>`: grava uma linha JSON em `process.env.LEADS_FILE ?? 'data/leads.jsonl'` e cria a pasta se ela não existir.
  - `POST /api/lead` responde `200 {ok:true}`, ou `400 {ok:false, error}` quando o e-mail ou o telefone são inválidos. Limite de body: 100kb. `GET /health` responde `{ok:true}`.

- [ ] **Passo 1.** Escrever `test/validate.test.js`, com os casos:
  - `normalizePhone('+55 (11) 98765-4321','BR')==='11987654321'`
  - `isValidPhone('11987654321','BR')===true`
  - `'11887654321'` → false (o 3º dígito não é 9)
  - `'00987654321'` → false
  - `'11111111111'` → false
  - `isValidPhone('4155550123','US')===true`
  - `maskPhone('11987654321','BR')==='(11) 98765-4321'`
  - `isValidEmail('a@b.co')===true`, `'a@b'` → false
- [ ] **Passo 2.** Escrever `test/server.test.js`. Ele sobe `createApp` na porta 0 com um `saveLead` falso e chama via `fetch`:
  - lead válido → 200, e o `saveLead` foi chamado 1 vez com o `lead.email`;
  - e-mail inválido → 400;
  - telefone inválido → 400;
  - `GET /health` → 200.
- [ ] **Passo 3.** Rodar `npm test`. Esperado: FALHA.
- [ ] **Passo 4.** Implementar. O `server/index.js` importa o `../public/js/validate.js` e exporta `createApp`. Só chama `listen(process.env.PORT ?? 3000)` quando é executado direto, não quando é importado.
- [ ] **Passo 5.** Rodar `npm test`. Esperado: PASSA.
- [ ] **Passo 6.** Commit: `feat: validação e rota de lead`.

### Tarefa 6: casca visual (HTML, tokens, layout, landing)

**Arquivos:**
- Criar: `public/index.html`, `public/css/tokens.css`, `public/css/app.css`, `public/js/config.js`, `public/assets/guia.svg`, `public/assets/preview.svg`, `.claude/launch.json`

**Interfaces:**
- Produz:
  - Os atributos de estado no `<body>`: `data-view` (`intro|flow`), `data-stage` (`flow|reveal|lead|done`) e `data-pane` (`chat|report`).
  - Ganchos no DOM, usados pelas Tarefas 7–9:
    - `#progress`, `#chat` (`<ol aria-live="polite">`), `#guide-avatar`, `#report`;
    - `#report-fields [data-field=nome|objetivo|profissao|formacao]`;
    - `#path-card`, `#radar`, `#visa-cards`, `#badge-grid`, `#badge-count`, `#diagnosis`, `#toasts`;
    - `#tabs [data-pane-tab]`, `#tab-badge`, `[data-action=start]`.
  - `config.js` exporta `CONFIG = {brand:{name:'RumoEUA'}, guide:{name:'Lucas', role:'Guia RumoEUA', photo:'/assets/guia.svg'}, cta:{whatsapp:''}}`.
- `launch.json`: configuração `rumoeua`, `npm start`, porta 3000.

- [ ] **Passo 1.** `tokens.css`: cores, tipografia e curvas das Restrições globais; espaçamento 4/8/12/20/32/56; raios 8/14/24/pill; sombra `card`.
- [ ] **Passo 2.** `index.html` e `app.css`:
  - **Landing:** grid 1fr 1fr de até 1080px; uma coluna em ≤880px, com o texto primeiro. A imagem do relatório (`preview.svg`, uma ilustração simples do painel com o radar) fica girada -1.2deg e volta a 0 no hover.
  - **Fluxo:** barra de progresso sticky de 5px; grid `1fr 480px`, que vira `420px` em ≤1099px e uma coluna com abas sticky em ≤880px. O painel é sticky em `top:80px`, com rolagem própria. O chat tem `padding-bottom: 30vh` (18vh no celular).
  - **Esqueleto do painel:** os 4 campos com "—", o card "Seu caminho" com "???" e as seções 01, 02 e 03. A 03 começa com `data-locked` (blur + shimmer).
  - Bolhas, opções, CTA e toast seguem a spec, §8.
- [ ] **Passo 3.** Verificar com `preview_start` (rumoeua) e um screenshot da landing em desktop e em 375px. Esperado: nenhuma rolagem horizontal; o texto e o botão aparecem acima da dobra no celular.
- [ ] **Passo 4.** Commit: `feat: casca visual e landing`.

### Tarefa 7: motor do chat (`chat.js`, `app.js`, `analytics.js`)

**Arquivos:**
- Criar: `public/js/chat.js`, `public/js/app.js`, `public/js/analytics.js`

**Interfaces:**
- Consome: `QUESTIONS`, `MESSAGES`, `visibleQuestions`, `interpolate`, `firstName`, `computeResults`, `scoreDeltas`, `unlockedBadges`, `CONFIG`.
- Produz:
  - `createChat({ root, avatar, onAnswer, onEdit, onFinish })`, com os métodos:
    - `say(html[]) → Promise`
    - `ask(q, prev?) → Promise<value>`
    - `addUserBubble(qId, label)`
    - `truncateFrom(qId)`
    - `showChips(text[])`
  - `track(event, params)` em `analytics.js`: faz `(window.dataLayer ||= []).push({event, ...params})`.
- `app.js` guarda o estado `{answers, results, badges, firedDynamic:Set}` e percorre `visibleQuestions(answers)`. A cada resposta, faz nesta ordem:
  1. recalcula;
  2. chama o `report.update(...)` da Tarefa 8;
  3. mostra os chips de `scoreDeltas`;
  4. coloca as badges novas no toast;
  5. dispara as mensagens dinâmicas e `blockDone`;
  6. faz o `track('rumo_step', …)` e, para cada badge nova, `track('rumo_badge', {badge_id})`.
- O clique em "Começar" faz `track('rumo_start')`.
- Comportamento:
  - Ritmo: 500ms de pausa e 900ms de "digitando…" antes de cada mensagem, 1200ms antes de cada pergunta. O "digitando…" tem `<span class="sr-only">Lucas está digitando</span>`.
  - Um único avatar flutuante, posicionado (translateY, 420ms) na última bolha do guia.
  - Escolha única avança sozinha em 380ms, e o timer reinicia se a pessoa trocar a opção. Múltipla escolha e texto usam "Continuar", que só habilita com resposta válida. Enter envia o texto.
  - Teclas 1–9 escolhem a opção. O foco vai para a primeira opção (ou para o input) de cada nova pergunta.
  - O lápis ✎ chama `truncateFrom(qId)` e volta àquela pergunta com a resposta anterior marcada (`aria-pressed`).
  - Barra de progresso: o peso é 2 nas 10 primeiras respostas e 1,2 nas seguintes. A soma vai de 0 a 85% conforme o total de perguntas visíveis. O card de lead fica em 92% e o fim em 100%. Transição de 700ms.
  - Ao fim das perguntas, `stage='reveal'`: chama `report.revealPath(top)` e `track('rumo_path_reveal')`, depois as mensagens `beforeLead` e `onFinish()`.
- [ ] **Passo 1.** Implementar os três módulos.
- [ ] **Passo 2.** Verificar no navegador: ir da landing até o fim do bloco 2 com o teclado (teclas 1–4); editar `profissao` pelo lápis e trocar para Artes; conferir que `t_artes` e `t_exposicoes` aparecem e que o chat abaixo foi apagado. Esperado: nenhum erro no console (`read_console_messages`, `onlyErrors`).
- [ ] **Passo 3.** Commit: `feat: motor do chat`.

### Tarefa 8: relatório ao vivo (`report.js`)

**Arquivos:**
- Criar: `public/js/report.js`

**Interfaces:**
- Consome: `VisaResult`, `BADGES`, os ganchos do DOM da Tarefa 6.
- Produz: `createReport(root)`, com os métodos:
  - `setField(name, text)`
  - `update(results, badgesUnlocked)`
  - `showDelta(visto, delta)`
  - `unlockBadge(id)`
  - `revealPath(top)`
  - `setDiagnosis(diag)`
  - `unlockDiagnosis()`
  - `onboarding()`
  - `bumpTab()`
- Comportamento:
  - **Campos:** `report-field-flash`, 720ms.
  - **Radar:** SVG 500×460, com 7 eixos a partir do topo no sentido horário, na ordem de `VISAS`. Grade em 25/50/75/100, polígono com preenchimento destaque a 0,25 de opacidade e pontos de raio 6 na cor do selo. Rótulos com nome e nota; "—" quando o visto não se aplica. `role="img"` e um `aria-label` com as notas.
  - **Cards de visto:** em dois grupos. Cada card tem barra de 12px que cresce em 480ms, selo colorido, e fica com opacidade 0,45 quando não se aplica. Chip "+N" que sobe e some em 2,4s.
  - **Badges:** tiles com `tabindex=0` e tooltip no hover ou no foco. `badge-unlock` dura 720ms. Toasts em fila no `#toasts` (`role=status`), 5s cada, entrando pela direita.
  - **Seu caminho:** `trophy-reveal` em 600ms, com título, visto e selo. Quando `top` é nulo, mostra "Caminho em construção".
  - **Diagnóstico:** 4 quadrantes (fortes em menta, lacunas em coral, pode obter em céu, alertas em âmbar). `unlockDiagnosis` tira o `data-locked`.
  - **Celular:** o `#tab-badge` conta as novidades e zera quando a aba Resultado é aberta. `onboarding()` faz o desktop pulsar a linha Nome 3 vezes; no celular, a aba Resultado pulsa até ser tocada.
- [ ] **Passo 1.** Implementar o `report.js` e ligá-lo no `app.js`.
- [ ] **Passo 2.** Verificar no navegador, desktop e 375px:
  - os chips "+N" aparecem no chat e no painel;
  - o radar e as barras mudam a cada resposta;
  - o toast aparece na primeira badge;
  - no celular, a aba Resultado mostra o contador.
- [ ] **Passo 3.** Commit: `feat: relatório ao vivo`.

### Tarefa 9: card de lead e final (`lead.js`)

**Arquivos:**
- Criar: `public/js/lead.js`

**Interfaces:**
- Consome: `normalizePhone`, `isValidPhone`, `maskPhone`, `isValidEmail`, `track`, `CONFIG`.
- Produz: `appendLeadCard(chatRoot, { onSubmit: (lead) => Promise<void> }) → void`.
- `app.js` monta o payload exatamente como na spec, §7. As UTMs vêm de `location.search`. O payload vai por `POST /api/lead`.
- **Se der certo:**
  - `report.setDiagnosis(...)` e `report.unlockDiagnosis()`;
  - `stage='done'` e progresso em 100%;
  - mensagens `afterLead`;
  - botão "Falar com um especialista" (`https://wa.me/${CONFIG.cta.whatsapp}`), só quando `cta.whatsapp` não está vazio;
  - `track('rumo_lead_submit', {visto, label, partner})`; o clique no botão do WhatsApp faz `track('rumo_cta_click')`.
- **Se der erro:** o `<p role="alert">` mostra o erro, o botão "Tentar de novo" volta a ficar habilitado e o diagnóstico continua travado.
- **Formulário:** seletor de país BR/US, máscara ao digitar que preserva a posição do cursor, foco automático no e-mail, e botão desabilitado com spinner enquanto envia.

- [ ] **Passo 1.** Implementar e ligar no `app.js`.
- [ ] **Passo 2.** Verificar no navegador:
  - e-mail inválido mostra o erro inline;
  - telefone `+55 11 98765-4321` colado é aceito;
  - um lead válido libera o diagnóstico e grava uma linha em `data/leads.jsonl`;
  - com o servidor parado (`preview_stop`), o envio mostra o erro com "Tentar de novo";
  - duplo clique gera um envio só.
- [ ] **Passo 3.** Commit: `feat: captura de lead e diagnóstico`.

### Tarefa 10: passada final e README

**Arquivos:**
- Criar: `README.md`

- [ ] **Passo 1.** `README.md`: como rodar (`npm install`, `npm start`, `npm test`); onde trocar o guia, a foto e o WhatsApp (`config.js`, `public/assets/guia.svg`); onde ligar Supabase ou HubSpot (`server/leadStore.js`); as pendências da spec, §11.
- [ ] **Passo 2.** Fluxo completo em desktop e em 375px: um perfil NIW forte e um perfil sem nenhum visto (todas as respostas D/Não). Esperado: o top é EB-2 NIW no primeiro e "Caminho em construção" no segundo, sem erros no console e sem rolagem horizontal.
- [ ] **Passo 3.** `npm test`. Esperado: todos passam.
- [ ] **Passo 4.** Commit: `docs: README e passada final`.
