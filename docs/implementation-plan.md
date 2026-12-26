# Plano de implementação — StyloFrog 2

1. Definir testes para mapeamento de notas, grafo de áudio, envelope, glissando e retomada do contexto. Confirmar RED antes de implementar.
2. Construir o motor com osciladores contínuos, envelope, formantes e LFO. Confirmar GREEN.
3. Construir a interface móvel com faixa cromática, oitavas, controles de timbre e feedback de estado.
4. Verificar sintaxe, suíte Node e teste de sinal Web Audio no navegador quando disponível.
5. Publicar por GitHub Pages com workflow de Actions que possa habilitar Pages, e confirmar o endereço HTTP antes de entregar.
6. Pedir ao usuário apenas a validação física final de áudio no iPhone, porque o ambiente automatizado não tem acesso ao alto-falante do aparelho.

## Critério de aceite
- Primeiro toque inicia o áudio e produz nota.
- Deslizar muda a altura sem interromper a voz nem criar osciladores novos.
- Soltar, cancelar o toque ou esconder a página fecha o envelope.
- Os controles mudam o timbre e o volume em tempo real.
- Testes automatizados passam; deploy é confirmado por resposta HTTP, não presumido.