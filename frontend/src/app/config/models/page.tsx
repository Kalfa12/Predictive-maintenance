"use client";

import React, { useEffect, useState, useCallback } from "react";
import AppShell from "@/components/AppShell";
import { useStore } from "@/store/useStore";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Legend, Cell,
  RadarChart, Radar, PolarGrid, PolarAngleAxis, PolarRadiusAxis,
} from "recharts";
import { BrainCircuit, Trophy, CheckCircle } from "lucide-react";
import axios from "axios";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

const MODEL_COLORS: Record<string, string> = {
  huber: "#8b5cf6",
  decision_tree: "#0ea5e9",
  random_forest: "#10b981",
  xgboost: "#f59e0b",
  mlp: "#ef4444",
  gradient_boosting: "#6366f1",
};

const MODEL_SHORT_NAMES: Record<string, string> = {
  huber: "Huber",
  decision_tree: "DecTree",
  random_forest: "RF",
  xgboost: "XGBoost",
  mlp: "MLP",
  gradient_boosting: "GBR",
};

export default function BenchmarkPage() {
  const { activeModel } = useStore();
  const [benchmarkData, setBenchmarkData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [selectingModel, setSelectingModel] = useState<string | null>(null);

  const fetchBenchmark = useCallback(async () => {
    try {
      const res = await axios.get(`${API}/api/v1/models/benchmark`);
      setBenchmarkData(res.data);
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { fetchBenchmark(); }, [fetchBenchmark]);
  useEffect(() => {
    const iv = setInterval(fetchBenchmark, 10000);
    return () => clearInterval(iv);
  }, [fetchBenchmark]);

  const handleSelectModel = async (key: string) => {
    setSelectingModel(key);
    try {
      await axios.post(`${API}/api/v1/models/select`, { model_key: key });
      await fetchBenchmark();
    } catch (e) { console.error(e); }
    finally { setSelectingModel(null); }
  };

  const models = benchmarkData?.models ?? {};
  const predictions = benchmarkData?.predictions ?? {};
  const currentActive = benchmarkData?.active_model ?? activeModel;

  // Build chart data
  const metricsChartData = Object.entries(models)
    .filter(([_, info]: [string, any]) => info.rmse != null)
    .map(([key, info]: [string, any]) => ({
      name: MODEL_SHORT_NAMES[key] ?? key,
      key,
      RMSE: info.rmse,
      MAE: info.mae,
      R2: Math.round((info.r2 ?? 0) * 100),
    }));

  // Radar data for model comparison
  const radarData = Object.entries(models)
    .filter(([_, info]: [string, any]) => info.rmse != null)
    .map(([key, info]: [string, any]) => {
      // Normalize: lower RMSE = better, higher R² = better
      const maxRmse = Math.max(...Object.values(models).map((m: any) => m.rmse ?? 0));
      const maxMae = Math.max(...Object.values(models).map((m: any) => m.mae ?? 0));
      return {
        model: MODEL_SHORT_NAMES[key] ?? key,
        Précision: Math.round((1 - (info.rmse / (maxRmse || 1))) * 100),
        Robustesse: Math.round((1 - (info.mae / (maxMae || 1))) * 100),
        R2: Math.round((info.r2 ?? 0) * 100),
      };
    });

  // Predictions chart
  const predChartData = Object.entries(predictions)
    .filter(([_, v]) => v != null)
    .map(([key, val]) => ({
      name: MODEL_SHORT_NAMES[key] ?? key,
      key,
      RUL: val,
    }));

  return (
    <AppShell>
      <div className="max-w-6xl mx-auto space-y-6">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
            <BrainCircuit className="w-5 h-5 text-indigo-600" />
            IA Lab — Benchmark des Modèles
          </h2>
          <p className="text-xs text-slate-400">Comparatif des modèles de prédiction RUL avec courbes de performance</p>
        </div>

        {loading ? (
          <div className="text-sm text-slate-400 text-center py-20">Chargement des données de benchmark…</div>
        ) : (
          <>
            {/* ── Model Comparison Table ── */}
            <Card className="bg-white border-slate-200 shadow-sm">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-slate-800">
                  Comparaison des Modèles
                </CardTitle>
                <CardDescription className="text-xs text-slate-400">
                  Cliquez sur un modèle pour le sélectionner comme modèle actif pour le pronostic RUL
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-slate-200">
                        <th className="text-left py-2.5 px-3 text-slate-500 font-medium">Modèle</th>
                        <th className="text-left py-2.5 px-3 text-slate-500 font-medium">Niveau</th>
                        <th className="text-center py-2.5 px-3 text-slate-500 font-medium">RMSE ↓</th>
                        <th className="text-center py-2.5 px-3 text-slate-500 font-medium">MAE ↓</th>
                        <th className="text-center py-2.5 px-3 text-slate-500 font-medium">R²</th>
                        <th className="text-center py-2.5 px-3 text-slate-500 font-medium">RUL Prédit</th>
                        <th className="text-center py-2.5 px-3 text-slate-500 font-medium">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {Object.entries(models).map(([key, info]: [string, any]) => {
                        const isActive = key === currentActive;
                        const isBest = key === benchmarkData?.models && Object.entries(models).reduce((best: any, [k, v]: [string, any]) =>
                          (v.rmse != null && (best == null || v.rmse < best.rmse)) ? { key: k, rmse: v.rmse } : best, null
                        )?.key;
                        const levelMap: Record<string, string> = {
                          huber: "Baseline Linéaire",
                          decision_tree: "Non-linéaire",
                          random_forest: "Ensemble",
                          xgboost: "Ensemble Avancé",
                          mlp: "Réseau de Neurones",
                          gradient_boosting: "Ensemble (Bonus)",
                        };

                        return (
                          <tr key={key} className={`border-b border-slate-100 ${isActive ? "bg-indigo-50/50" : ""}`}>
                            <td className="py-2.5 px-3">
                              <div className="flex items-center gap-2">
                                <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: MODEL_COLORS[key] ?? "#94a3b8" }} />
                                <span className="font-medium text-slate-800">{info.display_name}</span>
                                {isActive && (
                                  <Badge variant="outline" className="text-[9px] border-indigo-200 text-indigo-700 bg-indigo-50 ml-1">
                                    Actif
                                  </Badge>
                                )}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-slate-500">{levelMap[key] ?? "—"}</td>
                            <td className="py-2.5 px-3 text-center font-mono text-slate-800">{info.rmse ?? "—"}</td>
                            <td className="py-2.5 px-3 text-center font-mono text-slate-800">{info.mae ?? "—"}</td>
                            <td className="py-2.5 px-3 text-center font-mono text-slate-800">{info.r2 ?? "—"}</td>
                            <td className="py-2.5 px-3 text-center font-mono text-slate-800">
                              {predictions[key] != null ? `${predictions[key]} h` : "—"}
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              {isActive ? (
                                <CheckCircle className="w-4 h-4 text-indigo-600 mx-auto" />
                              ) : (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-6 text-[10px] border-slate-200"
                                  disabled={selectingModel === key || info.rmse == null}
                                  onClick={() => handleSelectModel(key)}
                                >
                                  {selectingModel === key ? "..." : "Sélectionner"}
                                </Button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>

            {/* ── Charts Row ── */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* RMSE / MAE Bar Chart */}
              <Card className="bg-white border-slate-200 shadow-sm">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium text-slate-800">
                    Erreurs de Prédiction (RMSE / MAE)
                  </CardTitle>
                  <CardDescription className="text-xs text-slate-400">Plus bas = meilleur</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="h-[260px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={metricsChartData} margin={{ top: 5, right: 10, left: -10, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                        <XAxis dataKey="name" stroke="#cbd5e1" fontSize={10} axisLine={false} tickLine={false} />
                        <YAxis stroke="#cbd5e1" fontSize={10} axisLine={false} tickLine={false} />
                        <Tooltip contentStyle={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: 6, fontSize: 11 }} />
                        <Legend wrapperStyle={{ fontSize: 11 }} />
                        <Bar dataKey="RMSE" fill="#8b5cf6" radius={[3, 3, 0, 0]} />
                        <Bar dataKey="MAE" fill="#0ea5e9" radius={[3, 3, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>

              {/* RUL Predictions Comparison */}
              <Card className="bg-white border-slate-200 shadow-sm">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium text-slate-800">
                    Prédictions RUL en Temps Réel
                  </CardTitle>
                  <CardDescription className="text-xs text-slate-400">Chaque modèle prédit indépendamment la RUL</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="h-[260px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={predChartData} margin={{ top: 5, right: 10, left: -10, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                        <XAxis dataKey="name" stroke="#cbd5e1" fontSize={10} axisLine={false} tickLine={false} />
                        <YAxis stroke="#cbd5e1" fontSize={10} axisLine={false} tickLine={false}
                          label={{ value: "RUL (h)", angle: -90, position: "insideLeft", offset: 15, fontSize: 10, fill: "#94a3b8" }} />
                        <Tooltip
                          contentStyle={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: 6, fontSize: 11 }}
                          formatter={(v: any) => [`${v} h`, "RUL"]}
                        />
                        <Bar dataKey="RUL" radius={[3, 3, 0, 0]}>
                          {predChartData.map((entry, idx) => (
                            <Cell key={idx} fill={MODEL_COLORS[entry.key] ?? "#94a3b8"} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* ── R² Score Comparison ── */}
            <Card className="bg-white border-slate-200 shadow-sm">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-slate-800 flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-amber-500" />
                  Score R² — Coefficient de Détermination
                </CardTitle>
                <CardDescription className="text-xs text-slate-400">Plus proche de 100% = meilleur ajustement</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {metricsChartData
                    .sort((a, b) => b.R2 - a.R2)
                    .map((m, i) => (
                    <div key={m.key} className="flex items-center gap-3">
                      <span className="text-xs text-slate-500 w-6">{i + 1}.</span>
                      <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: MODEL_COLORS[m.key] ?? "#94a3b8" }} />
                      <span className="text-xs font-medium text-slate-700 w-24">{m.name}</span>
                      <div className="flex-1 bg-slate-100 rounded-full h-2.5 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-700"
                          style={{ width: `${Math.max(0, m.R2)}%`, backgroundColor: MODEL_COLORS[m.key] ?? "#94a3b8" }}
                        />
                      </div>
                      <span className="text-xs font-semibold text-slate-800 w-12 text-right">{m.R2}%</span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </AppShell>
  );
}
