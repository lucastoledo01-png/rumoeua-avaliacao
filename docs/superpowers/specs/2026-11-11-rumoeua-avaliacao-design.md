# Avaliação de vistos RumoEUA: design

**Data:** 2026-11-11 · **Status:** aprovada em 2026-11-12

## 1. Objetivo

Uma avaliação gratuita de perfil para vistos americanos (imigratórios e não imigratórios). A experiência copia os **padrões de interação** do self-assessment da Full Stack Marketing (chat roteirizado + relatório que se preenche ao vivo + gamificação). A **pontuação** vem do VisaMatch.

**Sucesso:**
- A pessoa termina em 8–10 minutos e sai com um relatório de compatibilidade com 7 vistos.
- O lead (nome, e-mail, WhatsApp) é capturado antes do diagnóstico.
- As notas batem com o `calcScore` do VisaMatch para os mesmos dados.

**Fora do escopo da v1:** PDF, Stories, link de compartilhamento, texto gerado por IA, Turnstile, Supabase/HubSpot (a interface fica pronta), vistos B1/B2, F-1 e EB-5, retomar de onde parou, outros idiomas.

**Não copiar da FSM:** textos, fotos, logo, imagens, os finais de venda (live, aula, oferta) e a trava por senha.

## 2. Stack

- **Front:** HTML + CSS + JavaScript puro em módulos ES, sem build.
- **Servidor:** Express mínimo. Serve `public/` e tem uma rota `POST /api/lead`.
- **Testes:** `node:test` nos módulos puros (mapeamento, pontuação, badges, diagnóstico, validação).
- **Deploy:** Easypanel, igual ao VisaMatch.

```
server/
  index.js        Express: estático + /api/lead + /health
  leadStore.js    saveLead(lead): por enquanto grava em data/leads.jsonl
public/
  index.html
  css/tokens.css  paleta, tipografia, espaçamento, movimento
  css/app.css     layout e componentes
  js/config.js    marca, guia, WhatsApp do CTA
  js/scoring.js   calcScore + getClass copiados do VisaMatch (commit e16b4ab), só convertidos para ESM
  js/script.js    roteiro: perguntas, opções, mensagens do guia
  js/mapping.js   respostas → campos do VisaMatch + regra "se aplica"
  js/results.js   notas por visto, "Seu caminho", badges, diagnóstico
  js/report.js    painel do relatório (radar SVG, barras, badges, diagnóstico)
  js/chat.js      motor do chat (cursor, digitando, avatar, editar)
  js/lead.js      card de lead: máscara, validação, envio
  js/analytics.js dataLayer.push
  js/app.js       liga tudo
test/
```

**Regra de fronteira:** `scoring.js`, `mapping.js` e `results.js` não tocam no DOM. Recebem dados e devolvem dados, e por isso são testáveis no Node.

## 3. Fluxo

1. **Landing.** Título, subtítulo, "5 minutos · gratuito", botão "Começar avaliação" e, ao lado, uma imagem do relatório.
2. **Chat + relatório.** O guia conversa à esquerda e o relatório se preenche à direita. A ordem é Perfil → Reconhecimento → Carreira → Negócios → Vínculos.
3. **Análise e revelação.** Depois da última pergunta, um botão "Ver meu resultado"; ao tocar, cerca de 2,4s de "analisando" (frases no chat, pílula no relatório, spinner no botão Relatório) e então o card "Seu caminho" mostra o visto com a maior nota, com o painel brilhando.
4. **Lead.** Um card dentro do chat pede e-mail e WhatsApp.
5. **Diagnóstico liberado.** O blur sai da seção 03 e o guia manda a mensagem final com o botão "Falar com um especialista", que abre o WhatsApp.

**No celular** (≤880px), o chat e o relatório viram abas, Conversa e Resultado. A aba Resultado tem um contador de novidades.

**Regras de navegação:**
- Não há botão Voltar. Cada resposta do usuário tem um lápis que volta para aquela pergunta e apaga o que veio depois no chat. As respostas antigas continuam pré-marcadas.
- Toda pergunta é obrigatória.
- Escolha única avança sozinha 380ms depois do clique.
- Múltipla escolha e texto precisam do botão "Continuar".

## 4. Roteiro e mapeamento

A pontuação não muda: `calcScore(visto, p)` e `getClass(score, visto)` são copiados do VisaMatch sem alteração. O `mapping.js` monta o objeto `p` a partir das respostas, e **uma resposta pode preencher vários campos**.

### Bloco 1 · Perfil (sem pontos)

| id | Pergunta | Tipo | Vira |
|---|---|---|---|
| `nome` | Como você se chama? | texto, 2–60 caracteres | `{nome}` nas mensagens |
| `objetivo` | O que te leva aos EUA? | única, 5 opções (trabalhar, empreender, investir, família, explorando) | só aparece no relatório |
| `profissao` | Qual sua área? | única, ~14 opções em grade | `p.profissao`. Os valores contêm as palavras que o `calcScore` procura (Engenheiro, Médico, Dentista, Veterinário, Advogado, Desenvolvedor/TI, Piloto, Analista, Arquiteto, Enfermeiro). "Artes / Esportes / Entretenimento" libera duas perguntas no bloco 2 |
| `formacao` | Qual sua formação? | única, 10 opções | `p.grauFormacao`, com a string exata do `grauMap` |

### Bloco 2 · Reconhecimento (critérios de EB-1A e O-1, que também alimentam o NIW)

| id | Tema | EB-1A | O-1 | NIW |
|---|---|---|---|---|
| `t_premios` | prêmios | `eb1_premios` | `o1_premios` | `niw_premios` |
| `t_assoc` | associações seletivas | `eb1_assoc` | `o1_assoc` | `hab_associacao` |
| `t_midia` | reportagens sobre você | `eb1_midia` | `o1_midia` | `niw_reportagens` |
| `t_avaliador` | avaliou o trabalho de outros | `eb1_avaliador` | `o1_avaliador` | `niw_bancas` |
| `t_contrib` | contribuições originais | `eb1_contrib` | `o1_contrib` | n/a |
| `t_lideranca` | liderança ou papel crítico | `eb1_lideranca` | `o1_lideranca` | n/a |
| `t_salario` | salário acima da média | `eb1_salario` | `o1_salario` | `hab_salario` |
| `t_artigos` | artigos publicados | `eb1_artigos` | `o1_artigos` | `niw_artigos` |
| `t_artes` | sucesso comercial em artes (só para artistas) | `eb1_artes` | n/a | n/a |
| `t_exposicoes` | exposições ou mostras (só para artistas) | `eb1_exposicoes` | n/a | n/a |

Cada pergunta tem 4 opções. Os rótulos mudam por pergunta, mas o nível de cada opção é fixo:

| Nível | Exemplo de rótulo | EB-1A | O-1 | NIW / hab |
|---|---|---|---|---|
| A | Sim, de alcance nacional ou internacional | `'Sim'` | `'Sim'` | `'Sim'` / `true` |
| B | Sim, em menor escala | `'Não possuo, mas posso obter'` | não preenche | `'Sim'` / `true` |
| C | Ainda não, mas consigo obter | `'Não possuo, mas posso obter'` | não preenche | não preenche |
| D | Não | `'Não'` | `'Não'` | não preenche |

Para o O-1 só são preenchidos os 8 campos que o VisaMatch pergunta hoje. `o1_artes` e `o1_exposicoes` ficam vazios porque, preenchidos com "Não", tirariam 20 pontos de todo mundo.

### Bloco 3 · Carreira (NIW)

| id | Pergunta | Vira |
|---|---|---|
| `c_cartas` | Tem ou conseguiria cartas de recomendação de pessoas relevantes? | "Tenho" ou "Consigo" → `niw_cartas='Sim'` |
| `c_pesquisa` | Participou de projetos de pesquisa? | Sim → `niw_pesquisa` |
| `c_palestras` | Deu palestras ou organizou eventos? | Sim → `niw_palestras` |
| `c_cursos` | Tem certificados de cursos na área? | Sim → `niw_cursos` |
| `c_licenca` | Tem licença de conselho (CREA, CRM, OAB…) ou certificação reconhecida? | Sim → `niw_licencas='Sim'` + `hab_licenca=true` |
| `c_habilidades` | Quais destes você tem? (múltipla) | diploma → `hab_diploma`; 10+ anos de experiência → `hab_10anos`; reconhecimento formal → `hab_reconhecimento`; "Nenhum" limpa as outras opções |

### Bloco 4 · Negócios

| id | Pergunta | Aparece se | Vira |
|---|---|---|---|
| `n_empresa` | Trabalha há 1+ ano (como dono, sócio, executivo ou funcionário) numa empresa fora dos EUA? | sempre | decide se o L-1 se aplica |
| `n_posicao` | Qual seu papel nela? | `n_empresa=Sim` | `p.posicao`, string exata |
| `n_funcionarios` | Quantos funcionários? | `n_empresa=Sim` | `p.numFunc`, string exata |
| `n_faturamento` | Faturamento anual? | `n_empresa=Sim` | `p.faturamento`, string exata |
| `n_tratado` | Tem cidadania de país com tratado E-2 (ex.: Itália, Portugal, Espanha, Japão)? | sempre | `p.tratado` |
| `n_investimento` | Quanto pretende investir nos EUA? | `n_tratado=Sim` | `p.investimento`, string exata |

### Bloco 5 · Vínculos

| id | Pergunta | Vira |
|---|---|---|
| `v_familia` | Tem cônjuge, pai/mãe ou filho(a) maior de 21 anos cidadão americano, ou cônjuge/pai/mãe com green card? | decide se Family se aplica |
| `v_oferta` | Tem oferta de emprego de empresa americana para cargo que exige graduação? | "Sim" → H-1B se aplica |
| `v_fundos` | Tem fundos disponíveis para o processo? | `p.fundos`, string exata |

**Total:** de 23 a 29 perguntas, conforme as ramificações.

### Se aplica / não se aplica

O `calcScore` dá 80 para H-1B e Family em qualquer caso, e 25 para L-1 sem empresa. Por isso existe uma camada antes dele:

- **L-1** só se aplica se `n_empresa=Sim`.
- **Family** só se aplica se `v_familia=Sim`.
- **H-1B** só se aplica se `v_oferta=Sim`.
- Os outros 4 sempre se aplicam. Um E-2 sem tratado cai sozinho em "Perfil Incompatível", e isso é informativo.

Um visto que não se aplica aparece como "Não se aplica": card apagado, ponto do radar em 0, e fica fora do "Seu caminho".

## 5. Relatório ao vivo

Tudo é recalculado a cada resposta.

- **Nota exibida** = `clamp(calcScore, 0, 100)`.
- **Selo e partner** = `getClass(notaBruta, visto)`.

**Seções do painel (escuro):**

1. **Cabeçalho.** Tagline, mês e ano, título. Atributos com ícone: Nome, Objetivo, Área, Formação. Cada um pisca quando é preenchido.
2. **Card "Seu caminho"** (fundo na cor de destaque). Mostra "???" até a última pergunta e depois revela o visto aplicável com a maior nota bruta. Em caso de empate, vale a ordem NIW, EB-1A, O-1, L-1, E-2, H-1B, Family. Cada visto tem um título:

   | Visto | Título |
   |---|---|
   | NIW | Profissional de Interesse Nacional |
   | EB-1A / O-1 | Talento Extraordinário |
   | L-1 | Executivo Internacional |
   | E-2 | Investidor por Tratado |
   | H-1B | Profissional Contratado |
   | Family | Reunião Familiar |

   Se nenhum visto tiver nota bruta ≥ 0, o título é "Caminho em construção".
3. **01 Compatibilidade.**
   - Radar SVG de 7 eixos, com a cor de cada ponto pela faixa da nota.
   - 7 cards com barra e selo, em dois grupos: **Green Card** (EB-2 NIW, EB-1A, Family) e **Não imigratórios** (O-1, L-1, E-2, H-1B).
   - A cor de cada visto vem do selo do `getClass`: Perfil Forte em menta, Moderado em céu, Em desenvolvimento em âmbar, Incompatível em coral. Assim o EB-1A usa os limites próprios dele (50/30/10).
4. **02 Conquistas.** Grade de ~22 badges e contador "N / 22". As bloqueadas ficam com 45% de opacidade, e passar o mouse ou focar mostra a descrição.
   - **Formação:** Doutor(a), Mestre, Veterano(a) (10+ anos).
   - **Reconhecimento**, nível A em: Premiado(a), Membro de elite, Na mídia (A ou B), Jurado(a), Inovador(a), Líder, Top salário, Autor(a) publicado(a).
   - **Carreira:** Bem recomendado(a), Pesquisador(a), Palestrante, Licenciado(a).
   - **Negócios:** Empresário(a) (fundador ou sócio), Investidor(a) (≥ US$ 51k), Cidadão do tratado.
   - **Vínculos:** Família nos EUA, Oferta na mão.
   - **Especiais:** Perfil Forte (algum visto ≥70), Múltiplos caminhos (3 ou mais vistos ≥40), Talento extraordinário (EB-1A ≥50).
5. **03 Diagnóstico.** Gerado por regras, sem IA. Fica com blur e "esqueleto" até o lead. Tem 4 quadrantes de até 5 itens cada:
   - **Pontos fortes:** respostas de nível A ou "Sim", ordenadas pela relevância para o visto do "Seu caminho".
   - **Lacunas:** critérios respondidos com "Não" que pesam no visto principal.
   - **Pode obter:** respostas de nível C ou "Consigo".
   - **Alertas:**
     - graduação há menos de 5 anos no NIW;
     - "Não tenho disponibilidade" de fundos;
     - E-2 sem tratado ("o Brasil não tem tratado E-2");
     - menos de 3 critérios de nível A para o EB-1A;
     - H-1B depende de sorteio anual;
     - o tempo de espera do Family varia por categoria.

## 6. Gamificação

**Ritmo do chat:**
- Antes de cada mensagem do guia: 500ms de pausa e 900ms de "digitando…" (três pontos), com texto acessível.
- 1200ms antes de cada pergunta.
- Um único avatar flutuante desliza até a última mensagem do guia.

**Feedback a cada resposta:**
- A bolha do usuário entra com fade e sobe 8px.
- Chips **"+N VISTO"**: aparecem acima da bolha e acima do card do visto. Só para deltas positivos, até 2 por resposta, os maiores primeiro.
- A barra do visto cresce em 480ms.

**Badges:** o tile acende com a animação `badge-unlock` e aparece um toast no canto, que fica 5s. Os toasts entram em fila e nunca se sobrepõem.

**Barra de progresso** (fina, fixa no topo):
- Anda mais rápido no começo: as 10 primeiras respostas pesam 2, as seguintes pesam 1,2.
- Vai de 0 a 85% nas perguntas, 92% no card de lead e 100% depois do lead.

**Mensagens de transição:** no fim de cada bloco, "Bloco N de 5 concluído", com um resumo de uma linha.

**Mensagens dinâmicas** (cada uma uma vez só):
- primeira badge;
- 5 badges;
- metade do caminho;
- algum visto passou de 70.

**Onboarding na primeira resposta:**
- Desktop: a linha "Nome" do painel pulsa.
- Celular: a aba Resultado pulsa até ser tocada.

**Melhorias sobre a FSM:**
- Teclas 1–9 escolhem a opção.
- O foco vai para cada nova pergunta.
- `prefers-reduced-motion` desliga todas as animações.

## 7. Lead

**Card dentro do chat:**
- Campos: e-mail e WhatsApp, com seletor 🇧🇷 +55 ou 🇺🇸 +1.
- Validação do WhatsApp BR: máscara `(XX) XXXXX-XXXX`, 10–11 dígitos, DDD de 11 a 99, e com 11 dígitos o terceiro deve ser 9.
- Validação do WhatsApp US: 10 dígitos.
- Validação do e-mail: regex simples.
- Os erros aparecem num elemento com `role="alert"`.

**`POST /api/lead`:**

```json
{
  "lead": { "nome": "", "email": "", "whatsapp": "+55..." },
  "answers": [{ "id": "t_premios", "value": "A" }],
  "profile": { "grauFormacao": "...", "eb1_premios": "Sim" },
  "results": [{ "visto": "EB-2 NIW", "score": 72, "label": "Perfil Forte", "partner": "liv", "applicable": true }],
  "top": { "visto": "EB-2 NIW", "label": "Perfil Forte", "partner": "liv" },
  "badges": ["mestre", "premiado"],
  "utm": { "utm_source": "..." },
  "meta": { "version": 1, "ts": "ISO", "ua": "..." }
}
```

**No servidor:** valida e-mail e WhatsApp, chama `saveLead()` (por enquanto uma linha em `data/leads.jsonl`) e responde `{ ok: true }`.

**Se o envio falhar:** mostra um erro com o botão "tentar de novo". Depois de 2 falhas de rede ou do servidor (5xx), o diagnóstico é liberado mesmo assim e o lead fica guardado no aparelho para ser reenviado sozinho (decisão de 2026-11-12, para não travar a pessoa). Erro de validação (4xx) nunca libera.

⚠️ O disco do container no Easypanel pode ser apagado. Antes de ir para produção, é preciso trocar o `saveLead` por Supabase ou HubSpot.

**Analytics** (`window.dataLayer.push`):
- `rumo_start`
- `rumo_step{index, question_id, block}`
- `rumo_badge{badge_id}`
- `rumo_path_reveal{visto, label}`
- `rumo_lead_submit{visto, label, partner}`
- `rumo_cta_click`

## 8. Visual

A estrutura e o movimento seguem a FSM. A identidade é própria.

**Cores** (paleta "WhatsApp", escolhida em 2026-11-12 depois de testar 4 opções):
- Página: cinza-claro `#F0F2F5`.
- Texto: `#111B21`.
- Painel do relatório: verde-petróleo escuro (`#0B141A`, `#111B21`, `#202C33`, linhas `#2A3942`).
- Destaque: verde-água `#00A884`, usado no card "Seu caminho", na tagline e no radar.
- Conversa: papel bege `#EFEAE2` com um padrão próprio de desenhos (aviões, passaportes, malas, pinos de mapa), balão do usuário verde-claro `#D9FDD3`, balão do guia branco.
- Cores dos selos (não mudaram): Perfil Forte, menta `#4FD69C`; Moderado, céu `#7CC4FF`; Em desenvolvimento, âmbar `#F4B740`; Incompatível, coral `#F0605D`.

**Tipografia:** Plus Jakarta Sans (400–800) e JetBrains Mono nos sobretítulos, ambas do Google Fonts.

**Componentes:**
- Bolha do guia: branca, com raio `14 14 14 2`.
- Bolha do usuário: verde-claro, com raio `18 18 4 18`.
- Opções: botões brancos de largura total, com raio 14. A opção marcada fica com fundo azul-marinho.
- CTA: pill azul-marinho.

**Layout e movimento:**
- Grid `1fr 480px`, que vira `420px` em ≤1099px e uma coluna com abas em ≤880px.
- O painel fica sticky em `top:80px`, com rolagem própria.
- Curva de movimento: `cubic-bezier(.22,1,.36,1)`.

## 9. Configuração (`config.js`)

| Chave | Valor inicial | Pendente |
|---|---|---|
| `brand.name` | RumoEUA | n/a |
| `guide.name` | Lucas | n/a |
| `guide.photo` | avatar provisório em SVG (inicial "L") | foto do Instagram @rumo.eu, a ser enviada |
| `cta.whatsapp` | vazio (o botão fica oculto) | número |

## 10. Testes

**Unitários (`node --test`):**
- `scoring.js` dá os mesmos números do VisaMatch para 3 perfis de referência.
- `mapping.js`: cada nível A/B/C/D preenche os campos certos; a ramificação esconde as perguntas certas; as regras de "se aplica" funcionam.
- `results.js`: "Seu caminho" com desempate; cada badge acende na condição certa; cada regra do diagnóstico funciona.
- `lead.js`: validação BR e US, máscara.

**Manual no navegador:** fluxo completo no desktop e no celular (375px), editar uma resposta com o lápis, e lead com erro e com sucesso.

## 11. Pendências para a equipe

1. Foto do guia (a do Instagram @rumo.eu).
2. Número de WhatsApp do CTA.
3. Destino dos leads (Supabase e/ou HubSpot).
4. **Revisão jurídica (depois da v1):** os textos das perguntas, os níveis A/B/C/D e as frases dos alertas são um rascunho e precisam passar por um advogado antes de ir ao ar.
