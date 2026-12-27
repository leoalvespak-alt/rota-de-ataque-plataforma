# Áudio, legendas e entrega

## Escolha e direção da voz

Grave ou gere um trecho curto antes de fechar a duração das cenas. Inclua a abertura e a parte que mais exige dicção, como um valor, uma sigla, uma palavra estrangeira ou duas leituras bem parecidas. Escute em velocidade normal. A voz precisa sustentar a intenção da cena, variar a entonação, articular palavras completas e respirar onde a ideia pede. Se a tomada soar lida, uniforme ou apressada, reescreva a frase para a fala, refine a direção ou troque de voz antes de sincronizar.

Para Reels narrados da Rota em pt-BR, use o Gemini TTS quando estiver disponível e autorizado, sem deixar de considerar uma gravação natural adequada ao projeto. Puck funcionou no lote da Virada 2026–2027. Dirija cada tomada conforme a peça: comparação com surpresa contida, humor com pausa antes da reação, questão com dicção clara e ênfase nos termos comparados. Texto, pausas e tom devem ser próprios da cena. Priorize uma tomada corrida quando favorecer a conversa. Insira uma espera de jogo ou de leitura numa pausa limpa, após identificar o ponto no WAV.

Quando o usuário indicar o estúdio Gemini TTS, use a conexão da conta e baixe o WAV pelo acesso autenticado. Se essa via estiver indisponível, escolha outra voz expressiva já autorizada ou uma gravação local adequada. Capacidade de exportar áudio e naturalidade da voz são verificações distintas. Voz de sistema ou TTS local com cadência mecânica serve como guia até passar pelo mesmo teste de escuta. Se o ambiente só oferecer análise da forma de onda ou transcrição, registre que a naturalidade ainda precisa de escuta.

Para acesso direto autorizado ao provedor, use `scripts/tts.py`. O modelo e a voz vêm da conta do usuário. Confira os modelos vigentes na documentação do provedor. Guarde chaves só nas variáveis `GEMINI_API_KEY` ou `ELEVENLABS_API_KEY`.

```sh
python scripts/tts.py gemini roteiro.txt voz.wav --model gemini-3.8-flash-tts --voice Puck --style "Português brasileiro, conversa próxima, pausa antes da revelação, articule os valores com calma" --authorized
python scripts/tts.py elevenlabs roteiro.txt voz.mp3 --model eleven_multilingual_v2 --voice ID_DA_VOZ --authorized
```

Marque pontos de fala na forma de onda e confirme ouvindo. Use a transcrição automática para localizar trechos e confira palavras, siglas, valores e pontuação com o roteiro e a voz. Use `[{ "start": 0.4, "end": 1.8, "text": "Primeiro trecho" }]` com `captions.py cues.json legenda.srt` ou `.vtt`. O desenho cinético usa `RotaMotion.caption` ou anima tokens por esses mesmos tempos. Segmente por sentido, confira sincronização com a primeira sílaba e verifique a leitura no intervalo real. Para estilos complexos faça queima com ASS ou renderize na composição. Para texto acessível, entregue a faixa separada.

## Cortes de silêncio, velocidade e palavras

Mantenha uma única saída canônica `palavras-final.json`, com uma entrada `{ "start": 0.4, "end": 0.75, "text": "Primeiro" }` por palavra. Use a saída final para SRT, VTT, desenho cinético e agrupamentos editoriais. Agrupe palavras sem recalcular seus tempos. Transcreva após fechar cortes, mix e velocidade sempre que possível. A origem dos tempos deve ser explícita.

Para transcrição do bruto, associe `path` a cada palavra quando houver mais de uma fonte, usando caminhos relativos à lista de edição. A lista de cortes é a mesma usada no render, com `speed` opcional (1 por padrão). `timeline.py` calcula o número de quadros, duração e velocidade efetiva para áudio, vídeo e palavras. Palavras removidas somem da saída, cortes que interceptam palavras exigem revisão.

```sh
python scripts/media.py assemble edicao.json editado.mp4
python scripts/captions.py timeline palavras-bruto.json palavras-final.json --timeline raw --edit edicao.json --video editado.mp4
```

Se a transcrição veio do arquivo editado, use diretamente:

```sh
python scripts/captions.py timeline transcricao-editada.json palavras-final.json --timeline edited --video editado.mp4
```

Em ambos os casos, gere a faixa a partir da mesma saída:

```sh
python scripts/captions.py palavras-final.json legenda.srt
python scripts/media.py subtitle editado.mp4 legenda.srt final.mp4
```

Depois de qualquer corte adicional, gere novamente os tempos finais a partir da origem correta. Para montagem de takes com `align-voice`, transcreva a voz já montada se houver aceleração ou atraso. No MP4 exportado, compare os primeiros e últimos sons de cada palavra com sua legenda antes e depois de pelo menos duas emendas. Verifique a duração e os timestamps da faixa de legenda com FFprobe. O teste reproduzível `tests/verify-cut-captions.py` gera fala local, duas remoções de silêncio e um trecho acelerado. O teste usa atividade de áudio medida e verifica também os pacotes de legenda.

Num hit, alinhe a primeira borda audível à ação, conserve a cauda do efeito e deixe a fala sair do mascaramento. `media.py mix picture.mp4 voz.wav final.mp4 --music cama.wav --sfx 1.4 toque.wav` faz ducking, mix e normalização em uma passada. A entrada de vídeo perde o áudio original nesse comando. Para preservar ambiente, prepare stems com FFmpeg e combine-os ao score; preserve duração e cheque as passagens. Use `media.py inspect` para medir loudness e pico real após AAC. -16 LUFS e -1.5 dBTP são alvos de trabalho, sujeitos ao canal. Para especificação rígida, faça loudnorm em duas passadas com medidas da primeira.

Links dos provedores: [Gemini TTS](https://ai.google.dev/gemini-api/docs/speech-generation), [ElevenLabs TTS](https://elevenlabs.io/docs/api-reference/text-to-speech/convert).

## Voz local e montagem por take

No Windows, liste vozes do sistema com `powershell.exe -NoProfile -File scripts/voice-windows.ps1 -ListVoices`. Gere WAV com `powershell.exe -NoProfile -File scripts/voice-windows.ps1 -ScriptPath roteiro.txt -AudioPath voz.wav -VoiceName "Microsoft Maria Desktop"`. Selecione uma voz disponível e confira os termos de uso da voz escolhida. Em outros sistemas, importe o WAV da ferramenta local disponível.

Para juntar takes gravados em separado, preencha `[{"start":0.4,"end":2.75,"path":"take-01.wav","text":"Texto aprovado."}]`. Use o mesmo JSON em `media.py align-voice takes.json voz.wav` e `captions.py takes.json legenda.srt --duration 9`. O alinhador posiciona os áudios e recusa takes que exigiriam mais de 1,25× de aceleração. O mix recusa voz maior que o vídeo por padrão. `media.py subtitle final.mp4 legenda.srt acessivel.mp4` acrescenta uma faixa selecionável sem recodificar a imagem.

`media.py onsets score.wav ataques.json` mede subidas de energia em janelas de 20 ms. Compare os candidatos com o racional da cena e o quadro de contato. O detector ajuda a localizar impactos e entradas de fala. Ele não estima BPM, métrica musical nem alinhamento por palavra.
