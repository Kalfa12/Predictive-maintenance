"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import { usePathname } from "next/navigation";
import { useStore } from "@/store/useStore";
import { MessageCircle, X, Send, Sparkles, Loader2 } from "lucide-react";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

type Role = "user" | "assistant";
interface Msg { role: Role; content: string; }

const SUGGESTIONS = [
  "Que signifie la RUL actuelle ?",
  "Comment fonctionne le diagnostic de défaut ?",
  "Quel modèle est utilisé et pourquoi ?",
  "Explique le spectre FFT",
];

const INITIAL: Msg = {
  role: "assistant",
  content: "Bonjour 👋 Je suis l'assistant de la plateforme. Posez-moi une question sur les capteurs, les modèles, les défauts détectés ou l'état actuel du compresseur.",
};

export default function ChatWidget() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([INITIAL]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const pathname = usePathname();
  const { telemetry, rul, fault, faultMode, activeModel, statistics } = useStore();

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, streaming]);

  const send = useCallback(async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || streaming) return;

    const next: Msg[] = [...messages, { role: "user", content: trimmed }, { role: "assistant", content: "" }];
    setMessages(next);
    setInput("");
    setStreaming(true);

    const ctrl = new AbortController();
    abortRef.current = ctrl;

    try {
      const res = await fetch(`${API}/api/v1/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: ctrl.signal,
        body: JSON.stringify({
          messages: next.slice(0, -1).filter(m => m.content).map(m => ({ role: m.role, content: m.content })),
          context: {
            telemetry, rul, fault, fault_mode: faultMode,
            active_model: activeModel, statistics, page: pathname,
          },
        }),
      });

      if (!res.ok || !res.body) {
        setMessages(m => {
          const c = [...m];
          c[c.length - 1] = { role: "assistant", content: `⚠ Erreur ${res.status}. Vérifiez la clé DEEPSEEK_API_KEY côté serveur.` };
          return c;
        });
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      let acc = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.startsWith("data:")) continue;
          const data = line.slice(5).trim();
          if (data === "[DONE]") break;
          try {
            const j = JSON.parse(data);
            if (j.delta) {
              acc += j.delta;
              setMessages(m => {
                const c = [...m];
                c[c.length - 1] = { role: "assistant", content: acc };
                return c;
              });
            }
            if (j.error) {
              acc = `⚠ ${j.error}`;
              setMessages(m => {
                const c = [...m];
                c[c.length - 1] = { role: "assistant", content: acc };
                return c;
              });
            }
          } catch { /* ignore */ }
        }
      }
    } catch (e: any) {
      if (e?.name !== "AbortError") {
        setMessages(m => {
          const c = [...m];
          c[c.length - 1] = { role: "assistant", content: "⚠ Connexion au serveur impossible." };
          return c;
        });
      }
    } finally {
      setStreaming(false);
      abortRef.current = null;
    }
  }, [messages, streaming, telemetry, rul, fault, faultMode, activeModel, statistics, pathname]);

  const stop = () => abortRef.current?.abort();

  return (
    <>
      {/* Floating button */}
      <button
        onClick={() => setOpen(o => !o)}
        aria-label={open ? "Fermer l'assistant" : "Ouvrir l'assistant"}
        className={`fixed z-50 bottom-4 right-4 sm:bottom-6 sm:right-6 w-13 h-13 rounded-full shadow-lg flex items-center justify-center transition-all ${
          open ? "bg-slate-900 hover:bg-slate-800" : "bg-indigo-600 hover:bg-indigo-700"
        } text-white`}
        style={{ width: 52, height: 52 }}
      >
        {open ? <X className="w-5 h-5" /> : <MessageCircle className="w-5 h-5" />}
      </button>

      {/* Panel */}
      {open && (
        <div
          className="
            fixed z-40
            inset-0 sm:inset-auto
            sm:bottom-24 sm:right-6
            sm:w-[400px] sm:h-[600px]
            sm:rounded-2xl
            bg-white shadow-2xl border border-slate-200
            flex flex-col overflow-hidden
          "
        >
          {/* Header */}
          <div className="px-4 py-3 border-b border-slate-100 flex items-center gap-2 bg-gradient-to-r from-indigo-600 to-indigo-700 text-white">
            <div className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold leading-tight">Assistant IA</p>
              <p className="text-[10px] text-indigo-100 leading-tight">DeepSeek · contexte temps réel</p>
            </div>
            <button
              onClick={() => setOpen(false)}
              className="sm:hidden p-1.5 rounded-lg hover:bg-white/10"
              aria-label="Fermer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Messages */}
          <div ref={scrollRef} className="flex-1 overflow-y-auto px-3 py-3 space-y-3 bg-slate-50">
            {messages.map((m, i) => (
              <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[85%] px-3 py-2 rounded-2xl text-sm whitespace-pre-wrap leading-relaxed ${
                    m.role === "user"
                      ? "bg-indigo-600 text-white rounded-br-sm"
                      : "bg-white border border-slate-200 text-slate-800 rounded-bl-sm"
                  }`}
                >
                  {m.content || (streaming && i === messages.length - 1 ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-400" />
                  ) : null)}
                </div>
              </div>
            ))}

            {messages.length === 1 && !streaming && (
              <div className="pt-2 space-y-1.5">
                <p className="text-[10px] uppercase tracking-wider text-slate-400 px-1">Suggestions</p>
                {SUGGESTIONS.map(q => (
                  <button
                    key={q}
                    onClick={() => send(q)}
                    className="block w-full text-left text-xs px-3 py-2 rounded-lg bg-white border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50 text-slate-600 hover:text-indigo-700 transition-colors"
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Input */}
          <form
            onSubmit={(e) => { e.preventDefault(); send(input); }}
            className="px-3 py-3 border-t border-slate-100 bg-white flex gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={streaming ? "Réponse en cours…" : "Posez votre question…"}
              disabled={streaming}
              className="flex-1 text-sm px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-50 disabled:text-slate-400"
            />
            {streaming ? (
              <button
                type="button"
                onClick={stop}
                className="px-3 py-2 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-medium"
              >
                Stop
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim()}
                className="px-3 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-40 disabled:cursor-not-allowed"
                aria-label="Envoyer"
              >
                <Send className="w-4 h-4" />
              </button>
            )}
          </form>
        </div>
      )}
    </>
  );
}
