# StyloFrog — teclado clássico de duas oitavas

## Intenção
Transformar a faixa cromática atual em um instrumento visualmente próximo do stylophone/teclado eletrônico clássico: duas oitavas cromáticas completas, teclas naturais brancas e acidentes pretos, tocáveis diretamente por toque e arraste. Preservar o timbre frog e a rota de áudio iOS já validada.

## Experiência
- Teclado horizontal C3–B4: 24 semitons, 14 teclas brancas e 10 pretas.
- Teclas pretas sobrepostas às brancas, com geometria de piano; o hit-test deve priorizar acidentes pretos.
- Tocar e deslizar entre teclas sustenta uma voz e produz glissando sem recriar osciladores; soltar/cancelar silencia.
- A tela prioriza paisagem. Solicitar orientação landscape quando o navegador permitir; mostrar instrução de rotação em retrato quando não permitir.
- Pitch bend independente do teclado: faixa horizontal spring-return, centro neutro, extremos ±N semitons.
- Controle de extensão do bend: 1–24 semitons, padrão ±2.
- Knob de afinação geral: frequência de referência de A4, padrão 440 Hz, faixa 400–480 Hz, com leitura numérica e ajuste fino; 432 Hz deve ser selecionável.
- Manter controles Grunhido, Tremor e Volume.

## Áudio
- midiToFrequency(note, referenceHz=440) usa a referência configurável.
- Motor mantém frequência-base e pitch bend em semitons; bend é multiplicativo e contínuo.
- O bend volta a zero ao soltar o controle; liberar a tecla também silencia.
- Não alterar o roteamento iOS MediaStream/HTMLAudioElement existente.

## Layout (rascunho)
[ visor de nota / frequência ] [ A4 tuning knob ] [ controles de timbre ]
[ C3 D3 E3 F3 G3 A3 B3 C4 D4 E4 F4 G4 A4 B4 ]  (brancas)
[  C# D#   F# G# A#   C# D#   F# G# A#       ]  (pretas sobrepostas)
[ pitch bend  ← centro neutro → ] [ faixa ±2 st ]

## Abordagens consideradas
1. Estender a faixa cromática linear atual para 24 segmentos: simples, mas não oferece o teclado branco/preto pedido.
2. Teclado real de duas oitavas com hit-test de teclas e bend separado: escolhido; mantém a experiência de tocar e deslizar e representa corretamente as teclas naturais/acidentes.
3. Usar um componente de piano externo: rejeitado para manter o projeto leve, sem dependências e com comportamento iOS sob controle.

## Restrições e não objetivos
- HTML/CSS/ES modules e Web Audio API nativos; sem dependências de áudio, samples ou backend.
- Não mexer na rota de áudio iOS comprovada.
- Não incluir MIDI, gravação, polifonia ou presets nesta etapa.
- Testes automatizados não substituem a confirmação física do Safari no iPhone.
