"""
DeepSeek-powered chatbot that explains the platform and current live results.
Streams responses via Server-Sent Events.
"""
import os
import json
from typing import List, Optional

import httpx
from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

DEEPSEEK_API_KEY = os.environ.get("DEEPSEEK_API_KEY", "")
DEEPSEEK_URL = "https://api.deepseek.com/chat/completions"
DEEPSEEK_MODEL = "deepseek-chat"

router = APIRouter()


SYSTEM_PROMPT = """Tu es un assistant intégré à une plateforme de maintenance prédictive industrielle. Tu réponds toujours en français, de manière concise (3-6 phrases maximum sauf si l'utilisateur demande plus de détails) et pédagogique.

## Plateforme
- Application full-stack : FastAPI (backend) + Next.js/React (frontend) + SQLite/TimescaleDB.
- Architecture en deux blocs : Configuration (capteurs, défauts, modèles IA) et Supervision (vue globale, analyse vibratoire, diagnostic, pronostic & RUL, journal).
- Télémétrie live via WebSocket toutes les 500 ms (température, pression, vibration).

## Données d'entraînement
- Dataset NASA CMAPSS FD001 (Commercial Modular Aero-Propulsion System Simulation).
- ~100 moteurs turbofan, 21 capteurs, dégradation monotone, ~19 500 échantillons train / 5 204 test.
- RUL plafonnée à 125 cycles. 15 capteurs retenus (variance non nulle) → 45 features (mean + std sur fenêtre de 5 cycles).

## Modèles entraînés (RUL)
- Huber (RMSE 23.61, R² 0.655)
- Decision Tree (26.28, 0.573)
- Random Forest (19.64, 0.762)
- MLP (19.45, 0.766)
- Gradient Boosting (18.80, 0.781)
- XGBoost (18.75, 0.782) — modèle actif par défaut

## Détection d'anomalies
- IsolationForest non-supervisé, entraîné sur la phase normale des moteurs.
- Trois niveaux : Normal, Avertissement, Critique.

## Classification de défauts (4 familles classiques)
- Déséquilibre (imbalance) : pic dominant à 1×f₀
- Désalignement (misalignment) : pic à 2×f₀
- Défaut de roulement (bearing) : énergie large bande haute fréquence (≥ 5×f₀)
- Desserrage (looseness) : sous-harmonique à 0.5×f₀ + bruit de fond élevé
- f₀ = RPM/60, lue depuis la table machines.

## Indicateurs vibratoires affichés
- RMS, Kurtosis, Peak-to-Peak, Facteur de Crête
- FFT (fenêtre de Hanning)

## Règles de réponse
- Si la question concerne l'état actuel (RUL, défaut détecté, etc.), réfère-toi au CONTEXTE LIVE fourni en début de conversation.
- Si tu ne sais pas, dis-le ; ne fabrique pas de chiffres.
- Reste sobre, technique mais accessible.
"""


class ChatMessage(BaseModel):
    role: str  # "user" | "assistant"
    content: str


class PlatformContext(BaseModel):
    telemetry: Optional[dict] = None
    rul: Optional[float] = None
    fault: Optional[dict] = None
    fault_mode: Optional[bool] = None
    active_model: Optional[str] = None
    statistics: Optional[dict] = None
    page: Optional[str] = None  # current route, e.g. "/diagnosis"


class ChatRequest(BaseModel):
    messages: List[ChatMessage]
    context: Optional[PlatformContext] = None


def _format_context(ctx: Optional[PlatformContext]) -> str:
    if not ctx:
        return ""
    parts = ["## CONTEXTE LIVE (état actuel de la plateforme)"]
    if ctx.page:
        parts.append(f"- Page consultée : {ctx.page}")
    if ctx.telemetry:
        t = ctx.telemetry
        parts.append(
            f"- Télémétrie : T={t.get('temperature')}°C, "
            f"P={t.get('pressure')} psi, V={t.get('vibration')} in/s"
        )
    if ctx.rul is not None:
        parts.append(f"- RUL estimée : {ctx.rul} cycles")
    if ctx.fault_mode is not None:
        parts.append(f"- Mode panne actif : {'oui' if ctx.fault_mode else 'non'}")
    if ctx.fault:
        f = ctx.fault
        parts.append(
            f"- Défaut détecté : {f.get('label_fr', f.get('fault_type'))} "
            f"(confiance {round(float(f.get('confidence', 0)) * 100)} %, "
            f"fréquence dominante {f.get('dominant_freq_hz')} Hz)"
        )
    if ctx.active_model:
        parts.append(f"- Modèle RUL actif : {ctx.active_model}")
    if ctx.statistics and ctx.statistics.get("vibration"):
        v = ctx.statistics["vibration"]
        parts.append(
            f"- Vibration RMS={v.get('rms')}, Kurtosis={v.get('kurtosis')}, "
            f"Crest={v.get('crest_factor')}"
        )
    return "\n".join(parts)


async def _stream_deepseek(messages: list[dict]):
    """Async generator yielding SSE-formatted chunks from DeepSeek."""
    headers = {
        "Authorization": f"Bearer {DEEPSEEK_API_KEY}",
        "Content-Type": "application/json",
    }
    payload = {
        "model": DEEPSEEK_MODEL,
        "messages": messages,
        "stream": True,
        "temperature": 0.4,
    }

    async with httpx.AsyncClient(timeout=60.0) as client:
        async with client.stream("POST", DEEPSEEK_URL, headers=headers, json=payload) as resp:
            if resp.status_code != 200:
                err = await resp.aread()
                yield f"data: {json.dumps({'error': err.decode('utf-8', errors='ignore')[:300]})}\n\n"
                return

            async for line in resp.aiter_lines():
                if not line or not line.startswith("data:"):
                    continue
                data = line[5:].strip()
                if data == "[DONE]":
                    yield "data: [DONE]\n\n"
                    return
                try:
                    chunk = json.loads(data)
                    delta = chunk.get("choices", [{}])[0].get("delta", {}).get("content", "")
                    if delta:
                        yield f"data: {json.dumps({'delta': delta})}\n\n"
                except json.JSONDecodeError:
                    continue


@router.post("/api/v1/chat")
async def chat(req: ChatRequest):
    if not DEEPSEEK_API_KEY:
        raise HTTPException(500, "DEEPSEEK_API_KEY non configurée côté serveur")

    if not req.messages:
        raise HTTPException(400, "messages vide")

    ctx_block = _format_context(req.context)
    system_content = SYSTEM_PROMPT + ("\n\n" + ctx_block if ctx_block else "")

    messages = [{"role": "system", "content": system_content}]
    for m in req.messages[-20:]:  # cap history to last 20 turns
        if m.role in ("user", "assistant"):
            messages.append({"role": m.role, "content": m.content})

    return StreamingResponse(
        _stream_deepseek(messages),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )
