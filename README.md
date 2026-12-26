# StyloFrog 2 — Classic Frog Stylophone

Um stylophone digital cromático para iPhone e desktop. O instrumento sintetiza o timbre de sapo em tempo real, sem samples nem serviços externos.

## Teclado
- Duas oitavas cromáticas completas, de C3 a B4.
- Teclas naturais brancas e acidentes pretos no arranjo clássico de teclado.
- Toque, segure e deslize para tocar e fazer glissando; solte para silenciar.
- Interface desenhada para paisagem. Em dispositivos que não permitem travar a orientação, o app mostra um aviso para girar o aparelho.

## Controles
- **Pitch Bend:** controle horizontal com retorno ao centro. A extensão é ajustável de ±1 a ±24 semitons (padrão ±2).
- **Master Tuning:** knob para escolher a frequência de referência de A4 entre 400 e 480 Hz. Inclui 432 Hz; padrão 440 Hz. Arraste verticalmente ou use as setas do teclado.
- **Grunhido:** corpo e nasalidade do timbre.
- **Tremor:** intensidade do vibrato.
- **Volume:** nível de saída.

## Áudio no iPhone
No Safari do iOS, a saída usa um MediaStream ligado a um elemento HTML de áudio, ativado durante o gesto do usuário. Essa rota foi validada em um iPhone físico. Se o iOS suspender o áudio após trocar de aplicativo, toque novamente no teclado.

## Rodar localmente
```sh
python3 -m http.server 8000
```
Abra `http://localhost:8000`.

## Testes
```sh
npm test
npm run test:browser
```
Os testes verificam mapeamento de notas, afinação, pitch bend, grafo de áudio, renderização do teclado e interação de ponteiro. Testes automatizados não substituem a confirmação física do áudio no iPhone.
