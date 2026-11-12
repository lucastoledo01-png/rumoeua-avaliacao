// Entrada para hospedagens que carregam o "arquivo de entrada" com require() (ex.: Hostinger Web Apps).
// O app é ESM, então importa dinamicamente e sobe o servidor na porta que a hospedagem passar.
import('./server/index.js')
  .then(({ createApp }) => {
    const port = Number(process.env.PORT || 3000);
    createApp().listen(port, () => console.log(`RumoEUA avaliação na porta ${port}`));
  })
  .catch(err => {
    console.error('[boot] falha ao iniciar:', err);
    process.exit(1);
  });
