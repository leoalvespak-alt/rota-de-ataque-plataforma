"""Optional authorized HTTP synthesis using Gemini or ElevenLabs."""
import argparse
import base64
import io
import json
import os
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import quote
from urllib.request import Request, urlopen
import wave


def synthesize(args):
    script = args.script.read_text(encoding="utf-8-sig").strip()
    if not script:
        raise ValueError("Roteiro vazio.")
    if args.output.exists():
        raise ValueError("A saída já existe.")
    if args.provider == "gemini":
        key = os.environ["GEMINI_API_KEY"]
        url = "https://generativelanguage.googleapis.com/v1beta/interactions"
        headers = {"x-goog-api-key": key}
        turn = {"type": "text", "text": script}
        if args.style:
            turn["annotations"] = [{"type": "speech_metadata", "style": args.style}]
        payload = {"model": args.model, "input": [{"type": "user_input", "content": [turn]}],
                   "response_format": {"type": "audio"},
                   "generation_config": {"speech_config": [{"voice": args.voice}]}}
    else:
        key = os.environ["ELEVENLABS_API_KEY"]
        url = "https://api.elevenlabs.io/v1/text-to-speech/" + quote(args.voice, safe="") + "?output_format=mp3_44100_128"
        headers = {"xi-api-key": key}
        payload = {"text": script, "model_id": args.model}
    request = Request(url, json.dumps(payload).encode(), {**headers, "Content-Type": "application/json"})
    with urlopen(request, timeout=120) as response:
        data = response.read()
    if args.provider == "gemini":
        parts = [part for step in json.loads(data).get("steps", []) if step.get("type") == "model_output"
                 for part in step.get("content", []) if part.get("type") == "audio"]
        if not parts:
            raise ValueError("Gemini retornou resposta sem áudio.")
        data = base64.b64decode(parts[-1]["data"], validate=True)
        with wave.open(io.BytesIO(data), "rb") as audio:
            if audio.getnframes() < 1:
                raise ValueError("O WAV voltou sem amostras.")
    with args.output.open("xb") as target:
        target.write(data)


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("provider", choices=["gemini", "elevenlabs"])
    cli.add_argument("script", type=Path)
    cli.add_argument("output", type=Path)
    cli.add_argument("--model", required=True)
    cli.add_argument("--voice", required=True)
    cli.add_argument("--style", help="Direção de fala no Gemini")
    cli.add_argument("--authorized", action="store_true")
    args = cli.parse_args()
    if not args.authorized:
        cli.error("O envio do roteiro e o consumo da API exigem autorização explícita.")
    if args.style and args.provider != "gemini":
        cli.error("--style é específico do Gemini")
    suffix = ".wav" if args.provider == "gemini" else ".mp3"
    if args.output.suffix.lower() != suffix:
        cli.error(f"Saída esperada: {suffix}")
    try:
        synthesize(args)
    except HTTPError as exc:
        cli.exit(2, f"Provedor respondeu HTTP {exc.code}.\n")
    except (KeyError, ValueError, OSError, wave.Error, EOFError) as exc:
        cli.exit(2, f"Falha de síntese: {exc}\n")
