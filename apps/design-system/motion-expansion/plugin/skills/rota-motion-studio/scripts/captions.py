"""Convert aligned cue JSON to SRT and WebVTT."""
import argparse
import json
import math
import sys
from pathlib import Path
from timeline import align_words, segments


def stamp(seconds, separator):
    seconds, ms = divmod(round(seconds * 1000), 1000)
    mins, seconds = divmod(seconds, 60)
    hours, mins = divmod(mins, 60)
    return f"{hours:02}:{mins:02}:{seconds:02}{separator}{ms:03}"


def encode(cues, vtt=False, duration=None):
    output = ["WEBVTT", ""] if vtt else []
    previous = 0
    for index, cue in enumerate(cues, 1):
        start, end, text = cue["start"], cue["end"], cue["text"].strip()
        if not (math.isfinite(start) and math.isfinite(end) and start >= previous
                and round(end * 1000) > round(start * 1000) and text and "\n\n" not in text
                and "-->" not in text):
            raise ValueError(f"Cue {index} inválido ou sobreposto.")
        if duration is not None and end > duration + 0.0005:
            raise ValueError(f"Cue {index} ultrapassa o final do vídeo.")
        separator = "." if vtt else ","
        output.extend([str(index), f"{stamp(start, separator)} --> {stamp(end, separator)}", text, ""])
        previous = end
    return "\n".join(output) + "\n"


def word_timeline():
    from media import probe
    cli = argparse.ArgumentParser(description='Gera a única linha de palavras do vídeo editado.')
    cli.add_argument('input', type=Path)
    cli.add_argument('output', type=Path)
    cli.add_argument('--timeline', required=True, choices=('raw', 'edited'))
    cli.add_argument('--edit', type=Path)
    cli.add_argument('--video', type=Path, required=True)
    args = cli.parse_args(sys.argv[2:])
    try:
        words = json.loads(args.input.read_text(encoding='utf-8-sig'))
        for word in words:
            if len(word['text'].split()) != 1 or not 0 <= word['start'] < word['end'] < math.inf:
                raise ValueError('Informe um intervalo por palavra.')
        if args.timeline == 'raw':
            if args.edit is None:
                raise ValueError('Para o bruto, informe a mesma lista de cortes da montagem.')
            edit = json.loads(args.edit.read_text(encoding='utf-8-sig'))
            words = align_words(words, edit, args.edit.parent)
        elif args.edit is not None:
            raise ValueError('Os tempos editados já estão na timeline final; retire --edit.')
        words = [{'start': round(w['start'], 6), 'end': round(w['end'], 6), 'text': w['text']} for w in words]
        video = next(s for s in probe(args.video)['streams'] if s['codec_type'] == 'video')
        duration = float(video['duration'])
        if args.timeline == 'raw' and abs(duration - list(segments(edit))[-1]['end']) > 1 / edit['fps'] + .001:
            raise ValueError('A duração do MP4 diverge da lista de cortes usada para mapear as palavras.')
        encode(words, duration=duration)
        if not words:
            raise ValueError('Nenhuma palavra preservada.')
        with args.output.open('x', encoding='utf-8') as target:
            json.dump(words, target, ensure_ascii=False, indent=2)
            target.write('\n')
    except (ValueError, KeyError, TypeError, OSError, RuntimeError, StopIteration) as exc:
        cli.exit(2, f'{exc}\n')


if __name__ == "__main__" and sys.argv[1:2] == ['timeline']:
    word_timeline()
elif __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("cues", type=Path)
    cli.add_argument("output", type=Path)
    cli.add_argument("--duration", type=float, help="Duração da imagem em segundos.")
    args = cli.parse_args()
    try:
        if args.output.suffix.lower() not in {".vtt", ".srt"}:
            raise ValueError("A saída deve terminar em .srt ou .vtt.")
        cues = json.loads(args.cues.read_text(encoding="utf-8-sig"))
        if args.duration is not None and not 0 < args.duration < math.inf:
            raise ValueError("Duração inválida.")
        content = encode(cues, args.output.suffix.lower() == ".vtt", args.duration)
        with args.output.open("x", encoding="utf-8", newline="\n") as file:
            file.write(content)
    except (ValueError, KeyError, TypeError, OSError) as exc:
        cli.exit(2, f"{exc}\n")
