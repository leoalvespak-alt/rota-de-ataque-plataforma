"""Local inspections, excerpts and voice-first mix with FFmpeg."""
import argparse
from fractions import Fraction
import json
import math
from pathlib import Path
import re
import subprocess
import struct
from timeline import segments


def run(*args):
    result = subprocess.run(list(map(str, args)), capture_output=True, encoding="utf-8",
                            errors="replace", check=False)
    if result.returncode:
        raise RuntimeError(result.stderr.strip() or f"Exit {result.returncode}: {args[0]}")
    return result.stdout, result.stderr


def probe(path):
    return json.loads(run("ffprobe", "-v", "error", "-show_format", "-show_streams",
                          "-of", "json", path)[0])


def ff(*args):
    return run("ffmpeg", "-hide_banner", "-nostdin", *args)


def parse_log(log, label):
    return [float(match) for match in re.findall(
        rf"\b{label}[:=]\s*(-?\d+(?:\.\d+)?(?:e[+-]?\d+)?)", log, re.I)]


def compare_streams(video, audio, plan, fps):
    errors = []
    duration = float(video.get("duration", plan["duration"]))
    frame = 1 / fps
    if abs(duration - plan["duration"]) > frame + 0.001:
        errors.append(f"Duração do vídeo: {duration}, esperada {plan['duration']}")
    if plan.get("audioRequired") and not audio:
        errors.append("Áudio obrigatório ausente.")
    if audio:
        offset = float(audio.get("start_time", 0)) - float(video.get("start_time", 0))
        if abs(offset) > frame + 0.025:
            errors.append(f"Início da faixa de áudio deslocado em {offset:.3f} s.")
        if plan.get("audioRequired") and "duration" in audio:
            audio_end = offset + float(audio["duration"])
            if abs(audio_end - duration) > frame + 0.05:
                errors.append(f"A faixa de áudio termina {audio_end - duration:+.3f} s em relação ao vídeo.")
    return errors


def inspect(path, target, plan, interval, threshold):
    info = probe(path)
    video = next((s for s in info["streams"] if s["codec_type"] == "video"), None)
    audio = next((s for s in info["streams"] if s["codec_type"] == "audio"), None)
    if not video:
        raise ValueError("Arquivo sem stream de vídeo.")
    duration = float(info["format"]["duration"])
    fps = float(Fraction(video["avg_frame_rate"]))
    if fps <= 0 or duration <= 0:
        raise ValueError("FPS ou duração inválidos.")
    size = {key: video[key] for key in ("width", "height")}
    errors = []
    if plan:
        for key, value in {**size, "fps": fps}.items():
            if not math.isclose(value, plan[key], rel_tol=1e-4):
                errors.append(f"{key}: obtido {value}, esperado {plan[key]}")
        if abs(duration - plan["duration"]) > max(1 / fps, 0.06):
            errors.append(f"duração {duration}, esperada {plan['duration']}")
        errors.extend(compare_streams(video, audio, plan, fps))
    _, signals = ff("-i", path, "-an", "-vf",
                    "blackdetect=d=0:pix_th=0.08,freezedetect=n=-54dB:d=0.7,"
                    f"scale=384:-2,select='gt(scene,{threshold})',showinfo", "-f", "null", "-")
    _, loudness = (ff("-i", path, "-vn", "-af",
                       "silencedetect=n=-50dB:d=0.35,loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json",
                       "-f", "null", "-") if audio else ("", ""))
    measure = re.findall(r'\{\s*"input_i"[\s\S]+?\}', loudness)
    audio_levels = json.loads(measure[-1]) if measure else None
    targets = plan.get("audioTargets", {}) if plan else {}
    if targets:
        if not audio_levels:
            errors.append("Alvos de áudio definidos, mas a faixa não pôde ser medida.")
        else:
            lufs, peak = float(audio_levels["input_i"]), float(audio_levels["input_tp"])
            if "lufsRange" in targets:
                minimum, maximum = targets["lufsRange"]
                if not minimum <= lufs <= maximum:
                    errors.append(f"Loudness integrado {lufs} LUFS fora do intervalo {minimum} a {maximum}.")
            if "truePeakMax" in targets and (not math.isfinite(peak) or peak > targets["truePeakMax"]):
                errors.append(f"Pico verdadeiro {peak} dBTP acima do alvo {targets['truePeakMax']}.")
    report = {
        "source": path.name, **size, "fps": fps, "duration": duration,
        "audio_stream": bool(audio), "errors": errors,
        "cut_candidates": parse_log(signals, "pts_time"),
        "black_intervals": [{"start": float(a), "end": float(b)} for a, b in
                            re.findall(r"black_start:([\d.]+) black_end:([\d.]+)", signals)],
        "freeze_starts": parse_log(signals, "freeze_start"),
        "freeze_ends": parse_log(signals, "freeze_end"),
        "silence_starts": parse_log(loudness, "silence_start"),
        "silence_ends": parse_log(loudness, "silence_end"),
        "audio": audio_levels,
        "sheet_times": []
    }
    step = max(interval, duration / 24)
    times = [(i + 0.5) * step for i in range(math.ceil(duration / step))]
    report["sheet_times"] = [round(t, 3) for t in times if t < duration]
    if not report["sheet_times"]:
        report["sheet_times"] = [0]
    target.mkdir(parents=True, exist_ok=True)
    for index, time in enumerate(report["sheet_times"]):
        destination = target / f"frame-{index:02d}.png"
        ff("-y", "-ss", min(time, max(0, duration - 2 / fps)), "-i", path, "-frames:v", 1,
           "-vf", "scale=320:320:force_original_aspect_ratio=decrease,"
           "pad=320:320:(ow-iw)/2:(oh-ih)/2:0x242424", "-update", 1, destination)
    total = len(report["sheet_times"])
    ff("-y", "-framerate", 1, "-start_number", 0, "-i", target / "frame-%02d.png",
       "-frames:v", 1,
       "-vf", f"tile=4x{math.ceil(total/4)}:nb_frames={total}:padding=5:margin=5",
       "-update", 1, target / "sheet.png")
    (target / "report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n",
                                        encoding="utf-8")
    return bool(errors)


def mix(args):
    info = probe(args.video)
    picture = next((stream for stream in info["streams"] if stream["codec_type"] == "video"), None)
    if not picture:
        raise ValueError("Arquivo sem stream de vídeo.")
    duration = float(picture.get("duration", info["format"]["duration"]))
    if not (-70 <= args.lufs <= -5 and -9 <= args.true_peak <= 0 and math.isfinite(args.music_db)):
        raise ValueError("Alvos de loudness, pico verdadeiro ou volume inválidos.")
    if not args.allow_trim_voice:
        voice = probe(args.voice)
        stream = next((stream for stream in voice["streams"] if stream["codec_type"] == "audio"), None)
        if not stream:
            raise ValueError("Arquivo de voz sem stream de áudio.")
        voice_length = float(stream.get("duration", voice["format"]["duration"]))
        if voice_length > duration + 0.05:
            raise ValueError("A voz excede a duração da imagem. Ajuste a montagem ou autorize o corte.")
    inputs = ["-i", args.video, "-i", args.voice]
    filters = ["[1:a]aresample=48000,aformat=channel_layouts=stereo,apad[voice]"]
    sources = ["voice"]
    if args.music:
        inputs += ["-stream_loop", "-1", "-i", args.music]
        filters += [
            "[voice]asplit=2[dry][key]",
            f"[2:a]aresample=48000,aformat=channel_layouts=stereo,volume={args.music_db}dB[bed]",
            "[bed][key]sidechaincompress=threshold=0.035:ratio=6:attack=18:release=260[duck]"
        ]
        sources = ["dry", "duck"]
    for index, (start, path) in enumerate(args.sfx):
        position = float(start)
        if not math.isfinite(position) or not 0 <= position < duration:
            raise ValueError(f"Posição de efeito fora do vídeo: {start}")
        slot = 2 + bool(args.music) + index
        inputs += ["-i", path]
        name = f"fx{index}"
        filters.append(f"[{slot}:a]aresample=48000,aformat=channel_layouts=stereo,"
                       f"adelay={round(position * 1000)}:all=1[{name}]")
        sources.append(name)
    prefix = ''.join(f"[{s}]" for s in sources)
    filters.append(prefix + f"amix=inputs={len(sources)}:duration=first:normalize=0,"
                   f"atrim=duration={duration},loudnorm=I={args.lufs}:TP={args.true_peak}:LRA=11[out]")
    ff("-n", *inputs, "-filter_complex", ";".join(filters), "-map", "0:v:0", "-map", "[out]",
       "-c:v", "copy", "-c:a", "aac", "-ar", 48000, "-b:a", "192k", "-movflags", "+faststart",
       args.output)


def assemble(args):
    """Reframe an edit list and concatenate picture with compatible source audio."""
    edit = json.loads(args.edit.read_text(encoding="utf-8-sig"))
    width, height, fps = (edit[key] for key in ("width", "height", "fps"))
    if any(type(n) is not int or n <= 0 for n in (width, height, fps)) or width % 2 or height % 2:
        raise ValueError("Dimensões pares e FPS inteiro positivo são obrigatórios.")
    clips = list(segments(edit))
    if not clips:
        raise ValueError("A lista de cortes está vazia.")
    inputs, filters, slots = [], [], []
    for index, clip in enumerate(clips):
        path = args.edit.parent / clip["path"]
        start, end = clip["in"], clip["out"]
        info = probe(path)
        duration = float(info["format"]["duration"])
        if not 0 <= start < end <= duration + 0.01:
            raise ValueError(f"Corte fora do arquivo: {path}")
        length = clip['duration']
        speed = clip['effective_speed']
        tempo = f'atempo={speed:.12f}' if speed >= .5 else f'atempo={math.sqrt(speed):.12f},atempo={math.sqrt(speed):.12f}'
        inputs += ["-ss", start, "-t", end - start, "-i", path]
        filters.append(f"[{index}:v:0]setpts=(PTS-STARTPTS)/{speed:.12f},scale={width}:{height}:"
                       "force_original_aspect_ratio=decrease:force_divisible_by=2,"
                       f"pad={width}:{height}:(ow-iw)/2:(oh-ih)/2,"
                       f"setsar=1,fps={fps},tpad=stop_mode=clone:stop_duration={length},"
                       f"trim=end_frame={clip['frames']},setpts=PTS-STARTPTS,format=yuv420p[v{index}]")
        has_audio = any(stream["codec_type"] == "audio" for stream in info["streams"])
        sound = (f"[{index}:a:0]asetpts=PTS-STARTPTS,aresample=48000,"
                 f"aformat=channel_layouts=stereo,{tempo},apad" if has_audio else "anullsrc=r=48000:cl=stereo")
        filters.append(f"{sound},atrim=duration={length}[a{index}]")
        slots.append(f"[v{index}][a{index}]")
    filters.append("".join(slots) + f"concat=n={len(clips)}:v=1:a=1[outv][outa]")
    ff("-n", *inputs, "-filter_complex_threads", "2", "-filter_complex", ";".join(filters),
       "-map", "[outv]", "-map", "[outa]", "-c:v", "libx264", "-crf", 18,
       "-c:a", "aac", "-movflags", "+faststart", args.output)


def align_voice(args):
    cues = json.loads(args.cues.read_text(encoding="utf-8-sig"))
    if not cues or not 1 <= args.max_speed <= 2 or args.output.suffix.lower() != ".wav":
        raise ValueError("Informe takes com início e fim e uma velocidade máxima entre 1 e 2.")
    previous = 0
    inputs, filters, labels = [], [], []
    for index, cue in enumerate(cues):
        start, end = cue["start"], cue["end"]
        if not 0 <= previous <= start < end < math.inf:
            raise ValueError(f"Intervalo inválido ou sobreposto no take {index + 1}.")
        previous = end
        path = args.cues.parent / cue["path"]
        info = probe(path)
        stream = next((track for track in info["streams"] if track["codec_type"] == "audio"), None)
        if not stream:
            raise ValueError(f"Take sem áudio: {path}")
        length = float(stream.get("duration", info["format"]["duration"]))
        speed = max(1, length / (end - start))
        if speed > args.max_speed:
            raise ValueError(f"Take {index + 1} exige {speed:.2f}x. Regrave ou aumente seu intervalo.")
        inputs += ["-i", path]
        label = f"take{index}"
        filters.append(f"[{index}:a:0]aresample=48000,aformat=channel_layouts=mono,"
                       f"atempo={speed:.8f},atrim=duration={end-start},adelay={round(start*1000)},"
                       f"apad,atrim=duration={cues[-1]['end']}[{label}]")
        labels.append(f"[{label}]")
    filters.append("".join(labels) + f"amix=inputs={len(labels)}:duration=longest:normalize=0[voice]")
    ff("-n", *inputs, "-filter_complex", ";".join(filters), "-map", "[voice]",
       "-c:a", "pcm_s16le", args.output)


def onsets(args):
    if not 0.015 <= args.min_gap <= 5 or not 1 <= args.rise_db <= 60:
        raise ValueError("Intervalo entre ataques ou limiar inválido.")
    rate = 8000
    step = 160
    command = ["ffmpeg", "-v", "error", "-nostdin", "-i", str(args.input),
               "-map", "0:a:0", "-ac", "1", "-ar", str(rate), "-f", "s16le", "pipe:1"]
    previous_db = -100
    last = -args.min_gap
    events = []
    with subprocess.Popen(command, stdout=subprocess.PIPE) as pcm:
        index = 0
        while data := pcm.stdout.read(step * 2):
            powers = [value * value for (value,) in struct.iter_unpack("<h", data)]
            rms = math.sqrt(sum(powers) / len(powers)) / 32768
            level = 20 * math.log10(max(rms, 0.00001))
            t = index * step / rate
            rise = level - previous_db
            if level >= -46 and rise >= args.rise_db and t - last >= args.min_gap:
                events.append({"time": round(t, 3), "level_dbfs": round(level, 2),
                               "rise_db": round(rise, 2)})
                last = t
            previous_db = level
            index += 1
        if pcm.wait():
            raise ValueError("Falha ao decodificar a faixa para medir ataques.")
    with args.output.open("x", encoding="utf-8") as output:
        json.dump({"window_seconds": step / rate, "candidates": events}, output, indent=2)
        output.write("\n")


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    sub = cli.add_subparsers(dest="command", required=True)
    task = sub.add_parser("inspect")
    task.add_argument("video", type=Path)
    task.add_argument("folder", type=Path)
    task.add_argument("--plan", type=Path)
    task.add_argument("--interval", type=float, default=1)
    task.add_argument("--scene-threshold", type=float, default=0.24)
    task = sub.add_parser("excerpt")
    task.add_argument("video", type=Path)
    task.add_argument("output", type=Path)
    task.add_argument("--start", type=float, required=True)
    task.add_argument("--end", type=float, required=True)
    task = sub.add_parser("assemble")
    task.add_argument("edit", type=Path)
    task.add_argument("output", type=Path)
    task = sub.add_parser("subtitle")
    for key in ("video", "srt", "output"):
        task.add_argument(key, type=Path)
    task.add_argument("--language", default="por")
    task = sub.add_parser("align-voice")
    task.add_argument("cues", type=Path)
    task.add_argument("output", type=Path)
    task.add_argument("--max-speed", type=float, default=1.25)
    task = sub.add_parser("onsets")
    task.add_argument("input", type=Path)
    task.add_argument("output", type=Path)
    task.add_argument("--min-gap", type=float, default=0.12)
    task.add_argument("--rise-db", type=float, default=7)
    task = sub.add_parser("mix")
    for key in ("video", "voice", "output"):
        task.add_argument(key, type=Path)
    task.add_argument("--music", type=Path)
    task.add_argument("--music-db", type=float, default=-18)
    task.add_argument("--lufs", type=float, default=-16)
    task.add_argument("--allow-trim-voice", action="store_true",
                      help="Autoriza cortar a voz após o último quadro.")
    task.add_argument("--true-peak", type=float, default=-2,
                      help="Dá margem para variações de pico após a codificação AAC.")
    task.add_argument("--sfx", nargs=2, action="append", default=[], metavar=("SECONDS", "FILE"))
    args = cli.parse_args()
    try:
        if args.command == "inspect":
            if not 0 < args.interval < math.inf or not 0 < args.scene_threshold < 1:
                raise ValueError("Intervalo ou limiar inválido.")
            plan = json.loads(args.plan.read_text(encoding="utf-8-sig")) if args.plan else None
            return inspect(args.video, args.folder, plan, args.interval, args.scene_threshold)
        if args.command == "excerpt":
            if not 0 <= args.start < args.end < math.inf:
                raise ValueError("Intervalo inválido.")
            ff("-n", "-ss", args.start, "-i", args.video, "-t", args.end - args.start,
               "-map", "0:v:0", "-map", "0:a:0?", "-c:v", "libx264", "-c:a", "aac", args.output)
        elif args.command == "assemble":
            assemble(args)
        elif args.command == "align-voice":
            align_voice(args)
        elif args.command == "onsets":
            onsets(args)
        elif args.command == "subtitle":
            if args.srt.suffix.lower() != ".srt" or args.output.suffix.lower() != ".mp4":
                raise ValueError("Informe uma faixa .srt e uma saída .mp4.")
            if not re.fullmatch("[a-z]{3}", args.language):
                raise ValueError("Informe o código de idioma ISO 639-2, como por ou eng.")
            ff("-n", "-i", args.video, "-i", args.srt, "-map", "0:v:0", "-map", "0:a?",
               "-map", "1:s:0", "-c:v", "copy", "-c:a", "copy", "-c:s", "mov_text",
               "-metadata:s:s:0", f"language={args.language}", "-movflags", "+faststart", args.output)
        elif args.command == "mix":
            mix(args)
    except (ValueError, TypeError, KeyError, OSError, RuntimeError, OverflowError) as exc:
        cli.exit(2, f"{exc}\n")


if __name__ == "__main__":
    raise SystemExit(main())
