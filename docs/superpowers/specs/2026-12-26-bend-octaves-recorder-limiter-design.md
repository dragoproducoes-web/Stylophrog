# StyloFrog — bend, registro, gravação e proteção

## Intent and goals
Melhorar a execução em duas mãos, recuperar a escolha de oitavas, adicionar captura e exportação do master e reduzir clipping digital.

## Goals
- Bend circular ampliado, com controles independentes de alcance e sensibilidade.
- Seletor para deslocar duas oitavas cromáticas entre C1–B8.
- Gravador do master com REC/STOP, player, biblioteca persistente, download e compartilhamento.
- Proteção no caminho final de áudio, também presente no sinal gravado.

## Non-goals
Não alterar a rota de áudio iOS já validada; não adicionar polifonia, MIDI ou samples; não prometer proteção física contra volume excessivo ou SPL elevado.

## Approaches
1. Captura PCM via AudioWorklet: WAV e controle máximo, mas exige portar pipeline de captura complexo.
2. MediaRecorder a partir de MediaStreamDestination: captura master final, formato nativo por navegador e menor superfície de regressão. Escolhido nesta etapa; IndexedDB mantém os arquivos persistentes.
3. Gravação de tela/microfone: rejeitada porque não captura diretamente o áudio sintetizado.

## Design
- Deslocamento vertical normalizado pelo curso do pad multiplicado por sensibilidade 10–100%; alcance permanece ±1–24 st.
- Pad cresce de 66 para cerca de 104 px; sliders de alcance e sensibilidade ficam abaixo.
- Seletor escolhe C inicial e renderiza 24 notas até B da oitava seguinte.
- MediaStreamDestination passa a existir em navegadores compatíveis; iOS continua usando elemento HTML de áudio como saída audível e desktop mantém ligação direta ao destino.
- MediaRecorder captura o stream master; biblioteca IndexedDB persiste takes e fornece playback, download e Web Share quando suportado.
- Compressor de segurança seguido por WaveShaper com teto digital de -1 dBFS e oversampling 4x, antes da saída e da gravação.

## Caveats
MediaRecorder usa container/codec disponível no navegador (M4A/MP4, WebM ou OGG). O teto digital não controla o volume físico nem garante segurança auditiva em volumes excessivos.
