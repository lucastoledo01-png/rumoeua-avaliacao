// Copiado do VisaMatch (backend/src/lib/empregos.js) em 18/12/2026, sem mudar a lógica:
// só CommonJS para ES modules. Ao corrigir algo aqui, conferir se vale lá também.
// Ordena o histórico profissional do MAIS RECENTE para o mais antigo.
//
// Por que existe: o chat pergunta "a empresa onde trabalha atualmente ou onde
// trabalhou por último" e depois "a segunda empresa", sem exigir ordem. A pessoa
// pode informar o emprego atual em segundo lugar — e foi o que aconteceu num lead
// real: emp1 encerrado em 12/2023 e emp2 corrente desde 03/2025.
//
// O CRM e o PDF têm posições ROTULADAS ("Current Company", "Previous Company #1",
// "Empresa atual", "Empresa anterior"). Apresentar na ordem digitada faz o slot
// "atual" receber um emprego já encerrado, o que contradiz o próprio rótulo: quem
// lê o CRM entende que a pessoa ainda está num emprego que acabou.
//
// A ordenação acontece na APRESENTAÇÃO, não na coleta: o que a pessoa respondeu
// fica gravado como respondeu, e só a exibição é reorganizada.
const EM_CURSO = /atual|current|presente|em andamento/i;

// "MM/AAAA" → número comparável. Devolve 0 quando não reconhece.
function mesAno(v) {
  const m = String(v == null ? '' : v).trim().match(/^(\d{1,2})\/(\d{4})$/);
  if (!m) return 0;
  return Number(m[2]) * 12 + Number(m[1]);
}

// Quanto MAIOR, mais recente. Emprego em curso vence qualquer data.
function recencia(e) {
  if (EM_CURSO.test(String(e.saida == null ? '' : e.saida))) return Infinity;
  return mesAno(e.saida) || mesAno(e.entrada) || -Infinity;
}

function ordenaEmpregos(profile) {
  const p = profile || {};
  const brutos = [1, 2, 3].map(i => ({
    nome:    p['emp' + i + 'Nome'],
    ramo:    p['emp' + i + 'Ramo'],
    cargo:   p['emp' + i + 'Cargo'],
    entrada: p['emp' + i + 'Entrada'],
    saida:   p['emp' + i + 'Saida'],
    info:    p['emp' + i + 'Info'],
    posicaoOriginal: i,
  // `info` entra no filtro: a 3ª empresa é de propósito uma pergunta livre
  // ("função e datas, pode responder tudo junto") e grava só em emp3Info. Sem
  // considerá-la, um histórico que exista apenas por esse campo seria descartado
  // aqui e a resposta se perderia antes de chegar ao CRM.
  })).filter(e => e.nome || e.cargo || e.entrada || e.saida || e.info);

  // Comparação sem subtração: Infinity - Infinity é NaN e desordenaria dois
  // empregos marcados como atuais.
  return brutos
    .map((e, i) => ({ e, i }))
    .sort((a, b) => {
      const ka = recencia(a.e), kb = recencia(b.e);
      if (ka === kb) return a.i - b.i;   // empate mantém a ordem digitada
      return kb - ka;
    })
    .map(x => x.e);
}

export { ordenaEmpregos, recencia, mesAno, EM_CURSO };
