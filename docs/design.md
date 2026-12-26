# StyloFrog 2 — design

## Objetivo
Entregar um stylophone digital simples, imediatamente tocável em Safari no iPhone, com um timbre sintetizado que lembre um coaxar de sapo. A prioridade é som audível e gesto de tocar confiável; não é uma demonstração visual.

## Experiência
- Uma faixa metálica cromática com doze notas e mudança de oitava.
- Tocar, segurar e deslizar gera notas contínuas; soltar silencia.
- O primeiro toque na faixa ativa o Web Audio sem exigir um passo de configuração separado.
- Três controles: Grunhido (formantes e corpo), Tremor (vibrato) e Volume.
- Estado de áudio explícito: aguardando, ativo ou erro.

## Síntese
- Oscilador principal quadrado com ataque de frequência descendente curto para dar o caráter de coaxar.
- Oscilador secundário triangular uma oitava abaixo para reforçar o corpo.
- Dois filtros passa-faixa em paralelo para enfatizar regiões formânticas; um passa-baixas limita os harmônicos.
- Envelope de amplitude com ataque curto e soltura suave.
- LFO senoidal para vibrato ajustável.
- Compressor e controle mestre antes da saída.
- Osciladores mantidos ativos enquanto o instrumento está acordado; o glissando altera frequências existentes em vez de criar e destruir vozes a cada movimento.

## Compatibilidade e limites
HTML/CSS/ES modules e Web Audio API nativos, sem bibliotecas de áudio, fontes remotas ou samples. `AudioContext.resume()` é chamado diretamente no gesto do usuário. O tratamento de `pointerup`, `pointercancel`, `lostpointercapture` e mudança de visibilidade evita notas presas. A validação automatizada verifica a lógica e o sinal do motor; a última validação de saída física precisa ser feita num iPhone Safari.

## Fora do escopo
MIDI, gravação, polifonia, presets, sincronização, backend e publicação em loja.