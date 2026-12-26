# StyloFrog 2 — Classic Frog Stylophone + Synth

Um stylophone cromático de duas oitavas com timbre Frog original e uma seção de síntese programável. O áudio é gerado em tempo real pela Web Audio API; não usa samples nem serviços externos.

## Tocar

- **Teclado:** C3–B4, duas oitavas cromáticas completas, com teclas naturais brancas e acidentes pretos.
- **Mão direita:** toque, segure e deslize pelo teclado para tocar e fazer glissando. Solte para fechar a nota.
- **Mão esquerda — Pitch Bend:** controle circular à esquerda do teclado. Deslize verticalmente para subir ou descer a afinação. O botão volta ao centro quando o dedo é levantado. O alcance pode ser ajustado de ±1 a ±24 semitons; o padrão é ±2.
- **Master Tuning:** knob para escolher a referência de A4 entre 400 e 480 Hz. Inclui 432 Hz; padrão 440 Hz. Arraste verticalmente ou use as setas do teclado.
- **Grunhido, Tremor e Volume:** controles rápidos para o caráter Frog.

A interface prioriza a orientação horizontal. Em dispositivos que não permitem travar a orientação, o app mostra um aviso para girar o aparelho.

## Timbres e síntese avançada

Abra **Síntese Avançada & Efeitos** para editar o som em tempo real. O painel começa recolhido para deixar o instrumento livre durante a execução.

**Seis timbres iniciais:** Frog clássico, Square retro, Saw Lead, Brass, Glass e Bass. Selecione um preset como ponto de partida e depois altere os parâmetros.

**Fonte e osciladores:** formas de onda senoidal, triangular, dente de serra ou quadrada; sub-oscilador com forma de onda e nível independentes.

**Filtro e modulação:** low-pass, high-pass, band-pass, notch ou peaking; cutoff e ressonância/Q; velocidade e profundidade do vibrato.

**Envelope ADSR:** Attack, Decay, Sustain e Release ajustáveis.

**Efeitos com mistura dry/wet independente:**
- **Distortion:** saturação por waveshaper.
- **Chorus:** modulação de atraso e controle de velocidade.
- **Reverb:** convolução com impulso gerado localmente e duração de cauda ajustável.
- **Delay:** tempo e feedback ajustáveis. O feedback é limitado para manter a realimentação abaixo da unidade.

Os efeitos iniciam desligados, preservando o som Frog sem processamento adicional. Não há downloads de impulsos, samples, bibliotecas de áudio ou dependências externas.

## Áudio no iPhone

A rota de saída do Safari iOS usa um MediaStream ligado a um elemento HTML de áudio, ativado no gesto do usuário. Essa rota, que já havia sido validada no iPhone, foi mantida nesta expansão. Se o iOS suspender o áudio após trocar de aplicativo, toque novamente no teclado.

A interação de duas mãos foi verificada com eventos de ponteiro independentes no navegador. Ainda é necessário confirmar a resposta física simultânea dos dois polegares e a reprodução no aparelho específico.

## Rodar localmente

```sh
python3 -m http.server 8000
```

Abra `http://localhost:8000`.

## Testes

```sh
npm test
npm run test:browser
node --check src/main.js
node --check src/audio-engine.js
``

A suíte verifica o motor, os parâmetros de síntese, ADSR, efeitos, limites de feedback, reabertura do grafo de áudio, teclado cromático, pitch pad, retorno ao centro e gestos simultâneos. Testes automatizados não substituem a confirmação física no Safari de um iPhone.
