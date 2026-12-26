# StyloFrog 2 — Frog Voice Stylophone

Um stylophone digital, feito para tocar no iPhone e no desktop. O instrumento sintetiza o som em tempo real: dois osciladores, dois picos de formantes, filtro, envelope e vibrato. Não usa samples nem serviços externos.

## Tocar
1. Abra a página em Safari ou Chrome.
2. Toque em qualquer nota da faixa metálica. O primeiro toque também solicita a ativação do áudio.
3. Segure e deslize para fazer glissando. Solte para silenciar.
4. Use `−` e `+` para mudar a oitava. Ajuste Grunhido, Tremor e Volume enquanto toca.
5. Se o iOS suspender o áudio depois de trocar de app, toque novamente na faixa.

## Rodar localmente
```sh
python3 -m http.server 8000
```
Abra `http://localhost:8000`.

## Testes
```sh
npm test
```
Os testes unitários verificam mapeamento de notas, criação e roteamento do grafo de áudio, envelope, glissando sem criar novas vozes e retomada de um AudioContext suspenso. `tests/browser-audio.html` é um teste adicional com Web Audio real do navegador: mede o sinal no barramento de saída. Testes simulados não substituem a verificação final em Safari num iPhone físico.

## Limite de verificação
O projeto pode verificar que o navegador cria e processa um sinal de áudio; somente um teste num iPhone real confirma que o aparelho em questão reproduz esse sinal no alto-falante ou fone.