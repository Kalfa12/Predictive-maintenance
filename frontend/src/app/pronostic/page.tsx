"use client";

import React, { useEffect, useState, useCallback } from "react";
import AppShell from "@/components/AppShell";
import { useStore } from "@/store/useStore";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Legend, ReferenceLine, Area, AreaChart,
} from "recharts";
import { Timer, Wrench, TrendingDown, AlertTriangle } from "lucide-react";
import axios from "axios";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

/* ── Countdown Display ── */
function RulCountdown({ rul }: { rul: number }) {
  const days = Math.floor(rul / 24);
  const hours = rul % 24;
  const urgency = rul < 500 ? "text-rose-600" : rul < 2000 ? "text-amber-600" : "text-emerald-600";
  const bg = rul < 500 ? "bg-rose-50 border-rose-200" : rul < 2000 ? "bg-amber-50 border-amber-200" : "bg-emerald-50 border-emerald-200";

  return (
    <div className={`rounded-xl border p-6 text-center ${bg}`}>
      <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wider mb-2">
        Temps Restant Avant Maintenance
      </p>
      <div className={`text-5xl font-bold tabular-nums ${urgency}`}>
        {days}<span className="text-lg font-normal text-slate-400 mx-1">j</span>
        {hours}<span className="text-lg font-normal text-slate-400 mx-1">h</span>
      </div>
      <p className="text-sm text-slate-500 mt-2">{rul} heures</p>
      {rul < 500 && (
        <div className="flex items-center justify-center gap-1.5 mt-3 text-xs text-rose-600 font-medium">
          <AlertTriangle className="w-3.5 h-3.5" />
          Intervention urgente recommandée
        </div>
      )}
    </div>
  );
}

/* ── Health Index Display ── */
function HealthGaugeRing({ value }: { value: number }) {
  const circumference = 2 * Math.PI * 45;
  const offset = circumference - (value / 100) * circumference;
  const color = value >= 80 ? "#10b981" : value >= 50 ? "#f59e0b" : "#ef4444";

  return (
    <div className="flex flex-col items-center">
      <svg viewBox="0 0 100 100" className="w-32 h-32">
        <circle cx="50" cy="50" r="45" fill="none" stroke="#e2e8f0" strokeWidth="8" />
        <circle
          cx="50" cy="50" r="45" fill="none"
          stroke={color} strokeWidth="8" strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          transform="rotate(-90 50 50)"
          className="transition-all duration-700"
        />
        <text x="50" y="46" textAnchor="middle" fontSize="22" fontWeight="bold" fill={color}>{value}</text>
        <text x="50" y="60" textAnchor="middle" fontSize="8" fill="#94a3b8">/ 100</text>
      </svg>
      <span className="text-xs font-semibold mt-1" style={{ color }}>
        Health Index
      </span>
    </div>
  );
}

export default function PronosticPage() {
  const { rul, rulHistory, faultMode, activeModel } = useStore();
  const [modelInfo, setModelInfo] = useState<any>(null);
  const [compressorStatus, setCompressorStatus] = useState<any>(null);

  const fetchData = useCallback(async () => {
    try {
      const [modelRes, statusRes] = await Promise.all([
        axios.get(`${API}/api/v1/model/info`),
        axios.get(`${API}/api/v1/compressor/status`),
      ]);
      setModelInfo(modelRes.data);
      setCompressorStatus(statusRes.data);
    } catch (_) {}
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);
  useEffect(() => {
    const iv = setInterval(fetchData, 8000);
    return () => clearInterval(iv);
  }, [fetchData]);

  const currentRul = rul ?? compressorStatus?.rul ?? 4800;
  const healthScore = compressorStatus?.health_score ?? 100;

  // Build health history from RUL history
  const healthHistory = rulHistory.map((point) => ({
    ...point,
    health: Math.max(0, Math.min(100, Math.round((point.rul / 5000) * 100))),
  }));

  return (
    <AppShell>
      <div className="max-w-6xl mx-auto space-y-6">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
            <Timer className="w-5 h-5 text-indigo-600" />
            Pronostic & RUL
          </h2>
          <p className="text-xs text-slate-400">Évolution du Health Index et compte à rebours avant panne</p>
        </div>

        {/* ── Top Row: Countdown + Health + Model Info ── */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <RulCountdown rul={currentRul} />

          <Card className="bg-white border-slate-200 shadow-sm flex items-center justify-center">
            <CardContent className="py-5">
              <HealthGaugeRing value={Math.round(healthScore)} />
            </CardContent>
          </Card>

          <Card className="bg-white border-slate-200 shadow-sm">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-slate-800 flex items-center gap-2">
                <Wrench className="w-4 h-4 text-slate-400" />
                Modèle Actif
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2 text-xs">
                {[
                  ["Modèle", modelInfo?.rul_model],
                  ["Dataset", modelInfo?.dataset],
                  ["RMSE", modelInfo?.rul_rmse != null ? `${modelInfo.rul_rmse} cycles` : null],
                  ["MAE", modelInfo?.rul_mae != null ? `${modelInfo.rul_mae} cycles` : null],
                  ["R²", modelInfo?.rul_r2 != null ? `${(modelInfo.rul_r2 * 100).toFixed(1)}%` : null],
                  ["Échantillons", modelInfo?.n_train != null ? `${Number(modelInfo.n_train).toLocaleString()}` : null],
                ].map(([label, val]) => (
                  <div key={label as string} className="flex justify-between py-1 border-b border-slate-100">
                    <span className="text-slate-500">{label}</span>
                    <span className="text-slate-800 font-medium text-right max-w-[55%] truncate">{val || "—"}</span>
                  </div>
                ))}
                <div className="flex justify-between py-1">
                  <span className="text-slate-500">Statut</span>
                  <Badge variant="outline" className={`text-[10px] ${
                    modelInfo?.status === "loaded"
                      ? "border-emerald-200 text-emerald-700 bg-emerald-50"
                      : "border-amber-200 text-amber-700 bg-amber-50"
                  }`}>
                    {modelInfo?.status === "loaded" ? "En production" : "Règles métier"}
                  </Badge>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* ── RUL Trend Chart ── */}
        <Card className="bg-white border-slate-200 shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-slate-800">
              Tendance RUL — Durée de Vie Résiduelle
            </CardTitle>
            <CardDescription className="text-slate-400 text-xs">
              Modèle actif : {modelInfo?.rul_model ?? "—"} · mise à jour toutes les 5s
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-[260px]">
              {rulHistory.length < 2 ? (
                <div className="h-full flex items-center justify-center text-sm text-slate-400">
                  Collecte des données en cours… (premières prédictions dans ~5 secondes)
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={rulHistory} margin={{ top: 5, right: 10, left: -10, bottom: 0 }}>
                    <defs>
                      <linearGradient id="rulGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.15}/>
                        <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                    <XAxis
                      dataKey="timestamp"
                      stroke="#cbd5e1"
                      tickFormatter={v => new Date(v).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                      fontSize={10} axisLine={false} tickLine={false} tickMargin={8}
                    />
                    <YAxis stroke="#cbd5e1" fontSize={10} axisLine={false} tickLine={false} domain={["auto", "auto"]} />
                    <Tooltip
                      contentStyle={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: 6, fontSize: 11 }}
                      labelFormatter={v => new Date(v).toLocaleTimeString()}
                      formatter={(value: any) => [`${value} h`, "RUL"]}
                    />
                    <ReferenceLine y={1000} stroke="#f59e0b" strokeDasharray="4 4"
                      label={{ value: "Seuil Alerte", fontSize: 9, fill: "#f59e0b", position: "insideTopRight" }} />
                    <ReferenceLine y={500} stroke="#ef4444" strokeDasharray="4 4"
                      label={{ value: "Seuil Critique", fontSize: 9, fill: "#ef4444", position: "insideTopRight" }} />
                    <Area
                      type="monotone" dataKey="rul" name="RUL (h)"
                      stroke="#8b5cf6" strokeWidth={2.5} fill="url(#rulGradient)" dot={false} isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </div>
          </CardContent>
        </Card>

        {/* ── Health Index Evolution ── */}
        <Card className="bg-white border-slate-200 shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-slate-800">
              Évolution du Health Index
            </CardTitle>
            <CardDescription className="text-slate-400 text-xs">
              Score de santé dynamique (0–100%) dérivé de la RUL
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-[200px]">
              {healthHistory.length < 2 ? (
                <div className="h-full flex items-center justify-center text-sm text-slate-400">
                  En attente de données…
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={healthHistory} margin={{ top: 5, right: 10, left: -10, bottom: 0 }}>
                    <defs>
                      <linearGradient id="healthGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.15}/>
                        <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                    <XAxis
                      dataKey="timestamp"
                      stroke="#cbd5e1"
                      tickFormatter={v => new Date(v).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                      fontSize={10} axisLine={false} tickLine={false}
                    />
                    <YAxis stroke="#cbd5e1" fontSize={10} axisLine={false} tickLine={false} domain={[0, 100]} />
                    <Tooltip
                      contentStyle={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: 6, fontSize: 11 }}
                      labelFormatter={v => new Date(v).toLocaleTimeString()}
                      formatter={(value: any) => [`${value}%`, "Health Index"]}
                    />
                    <ReferenceLine y={50} stroke="#f59e0b" strokeDasharray="4 4" />
                    <ReferenceLine y={20} stroke="#ef4444" strokeDasharray="4 4" />
                    <Area
                      type="monotone" dataKey="health" name="Health Index (%)"
                      stroke="#10b981" strokeWidth={2} fill="url(#healthGradient)" dot={false} isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
