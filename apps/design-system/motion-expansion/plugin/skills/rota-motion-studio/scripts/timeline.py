"""Shared edit timeline for picture, sound and word alignment."""
import math
from pathlib import Path


def segments(edit):
    fps = edit['fps']
    if type(fps) is not int or fps <= 0 or not edit['clips']:
        raise ValueError('FPS inválido ou lista de cortes vazia.')
    cursor = 0
    for clip in edit['clips']:
        start, end, speed = clip['in'], clip['out'], clip.get('speed', 1)
        if not all(type(x) in (int, float) and math.isfinite(x) for x in (start, end, speed)) or not 0 <= start < end or not 0.5 <= speed <= 2:
            raise ValueError('Intervalo ou velocidade inválida (0,5 a 2).')
        frames = round((end - start) / speed * fps)
        if frames < 1:
            raise ValueError('Corte menor que um quadro.')
        duration = frames / fps
        yield {**clip, 'start': cursor / fps, 'end': (cursor + frames) / fps,
               'frames': frames, 'duration': duration, 'effective_speed': (end - start) / duration}
        cursor += frames


def align_words(words, edit, base):
    clips = list(segments(edit))
    sources = {str((base / clip['path']).resolve()) for clip in clips}
    output = []
    previous = {}
    for word in words:
        if 'path' not in word and len(sources) != 1:
            raise ValueError('Cada palavra do bruto precisa de path em edição com múltiplas fontes.')
        source = str((base / word['path']).resolve()) if 'path' in word else next(iter(sources))
        if source not in sources:
            raise ValueError(f'Fonte da palavra ausente na lista de cortes: {source}')
        if word['start'] < previous.get(source, 0):
            raise ValueError('Palavras fora de ordem ou sobrepostas na fonte.')
        previous[source] = word['end']
    for clip in clips:
        source = str((base / clip['path']).resolve())
        for word in words:
            if 'path' in word and str((base / word['path']).resolve()) != source:
                continue
            start, end = max(word['start'], clip['in']), min(word['end'], clip['out'])
            if end <= start:
                continue
            if start != word['start'] or end != word['end']:
                raise ValueError(f'Corte intercepta a palavra {word["text"]!r}; revise a emenda.')
            speed = clip['effective_speed']
            output.append({'start': clip['start'] + (start - clip['in']) / speed,
                           'end': clip['start'] + (end - clip['in']) / speed, 'text': word['text']})
    return sorted(output, key=lambda word: word['start'])
