# Plano — Bend, oitavas, gravador e proteção

- [x] Inspecionar o grafo Web Audio, layout e testes existentes.
- [x] Criar branch isolada a partir de main.
- [x] Implementar sensibilidade independente e ampliar o pad.
- [x] Implementar seletor C1–C7 com 24 teclas.
- [x] Implementar MediaRecorder, biblioteca IndexedDB e exportação/compartilhamento.
- [x] Adicionar compressão de segurança, ganho master máximo de 0,75 e teto final de -1 dBFS.
- [x] Adicionar testes de navegador e unidade.
- [x] Abrir PR em modo draft; CI final verde, aguardando validação física no iPhone.

## Verificação física pendente
No Safari do iPhone: multitouch real, Bend em sensibilidades diferentes, gravação de 10–20 s, playback, Salvar em Arquivos/Compartilhar e saída em volume moderado.


## Resultado automatizado
- 21/21 testes unitários passaram.
- 13/13 testes Playwright passaram, incluindo gravação real do master no Chromium e persistência da tomada na biblioteca local.
- `node --check src/main.js` e `node --check src/audio-engine.js` passaram.
- Run: https://github.com/dragoproducoes-web/Stylophrog/actions/runs/51982520320
- PR #6 permanece draft e não foi integrado à `main`; teste físico no iPhone ainda é necessário.
