# Execução

Use Node compatível com os lockfiles da release. Na pasta `runtime/<release>`, execute `npm ci` e, para Remotion, consulte as condições de licença aplicáveis antes de instalar e executar o motor. Instale as dependências específicas em `engines/remotion` quando autorizado. Chromium e FFmpeg são necessários para renderização local.

O comando `prepare` gera o projeto e os metadados da linha do tempo. A renderização deve seguir o runtime da release e o motor selecionado. Para HyperFrames, a composição preparada contém `index.html` e a linha `window.__timelines.main`. Use o fluxo de renderização documentado no projeto, confira os streams com `ffprobe` e abra o MP4.

Para legendas, use tempos da fala final. Ao transcrever o bruto, aplique o mesmo mapa de cortes e velocidades da edição. Compare palavras, SRT, VTT e áudio após a exportação. Nunca sobrescreva a seleção original para adaptar um projeto.
