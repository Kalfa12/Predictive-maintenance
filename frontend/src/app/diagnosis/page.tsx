"use client";

import React, { useEffect, useState, useCallback } from "react";
import AppShell from "@/components/AppShell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, ReferenceLine,
} from "recharts";
import { Stethoscope, Cog, GitBranch, Waves, Anchor, HelpCircle, Clock } from "lucide-react";
import axios from "axios";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

const FAULT_META: Record<string, { label: string; icon: React.ComponentType<{ className?: string }>; color: string; bg: string; border: string }> = {
  imbalance:    { label: "Déséquilibre",        icon: Cog,        color: "text-indigo-700", bg: "bg-indigo-50",  border: "border-indigo-200" },
  misalignment: { label: "Désalignement",       icon: GitBranch,  color: "text-amber-700",  bg: "bg-amber-50",   border: "border-amber-200" },
  bearing:      { label: "Défaut de roulement", icon: Waves,      color: "text-rose-700",   bg: "bg-rose-50",    border: "border-rose-200" },
  looseness:    { label: "Desserrage",          icon: Anchor,     color: "text-violet-700", bg: "bg-violet-50",  border: "border-violet-200" },
  unknown:      { label: "Indéterminé",         icon: HelpCircle, color: "text-slate-600",  bg: "bg-slate-50",   border: "border-slate-200" },
};

interface Diagnosis {
  fault_type: string;
  confidence: number;
  dominant_freq_hz: number;
  label_fr: string;
  description: string;
}

interface CurrentResponse {
  diagnosis: Diagnosis;
  fft: { frequencies: number[]; magnitudes: number[]; n_samples: number; sampling_rate: number };
  rpm: number;
  anomaly_active: boolean;
}

interface FaultEvent {
  id: number;
  timestamp: string;
  alert_id: number | null;
  fault_type: string;
  confidence: number;
  dominant_freq_hz: number;
}

export default function DiagnosisPage() {
  const [current, setCurrent] = useState<CurrentResponse | null>(null);
  const [history, setHistory] = useState<FaultEvent[]>([]);

  const fetchAll = useCallback(async () => {
    try {
      const [c, h] = await Promise.all([
        axios.get(`${API}/api/v1/diagnosis/current`),
        axios.get(`${API}/api/v1/diagnosis/history?limit=20`),
      ]);
      setCurrent(c.data);
      setHistory(h.data);
    } catch (e) { console.error(e); }
  }, []);

  useEffect(() => { fetchAll(); }, [fetchAll]);
  useEffect(() => {
    const iv = setInterval(fetchAll, 5000);
    return () => clearInterval(iv);
  }, [fetchAll]);

  const meta = current ? (FAULT_META[current.diagnosis.fault_type] ?? FAULT_META.unknown) : FAULT_META.unknown;
  const Icon = meta.icon;
  const fftChart = current?.fft.frequencies.map((f, i) => ({
    frequency: f,
    magnitude: current.fft.magnitudes[i] ?? 0,
  })) ?? [];

  return (
    <AppShell>
      <div className="max-w-6xl mx-auto space-y-6">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
            <Stethoscope className="w-5 h-5 text-indigo-600" />
            Diagnostic
          </h2>
          <p className="text-xs text-slate-400">
            Identification automatique du type de défaut à partir de la signature spectrale des vibrations.
          </p>
        </div>

        {/* Current diagnosis */}
        <Card className={`bg-white shadow-sm ${meta.border}`}>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-slate-800">État actuel</CardTitle>
            <CardDescription className="text-xs text-slate-500">
              {current?.anomaly_active
                ? "Anomalie active — défaut classifié."
                : "Pas d'anomalie active. La classification ci-dessous est à titre indicatif."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {!current ? (
              <p className="text-sm text-slate-400">Chargement…</p>
            ) : (
              <div className="flex flex-col md:flex-row gap-6">
                <div className={`flex-1 rounded-lg p-5 ${meta.bg}`}>
                  <div className="flex items-center gap-3 mb-3">
                    <div className="w-12 h-12 rounded-lg bg-white flex items-center justify-center">
                      <Icon className={`w-6 h-6 ${meta.color}`} />
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-slate-500 font-medium">Défaut détecté</p>
                      <p className={`text-xl font-bold ${meta.color}`}>{meta.label}</p>
                    </div>
                  </div>
                  <p className="text-xs text-slate-700">{current.diagnosis.description}</p>
                </div>
                <div className="flex-1 grid grid-cols-2 gap-3">
                  <Metric label="Confiance"          value={`${(current.diagnosis.confidence * 100).toFixed(1)} %`} />
                  <Metric label="Fréquence dominante" value={`${current.diagnosis.dominant_freq_hz.toFixed(3)} Hz`} />
                  <Metric label="Vitesse machine"     value={`${current.rpm.toFixed(0)} RPM`} />
                  <Metric label="Échantillons FFT"    value={`${current.fft.n_samples}`} />
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* FFT with dominant frequency annotated */}
        <Card className="bg-white border-slate-200 shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-slate-800">Spectre FFT — fréquence dominante annotée</CardTitle>
            <CardDescription className="text-xs text-slate-500">
              Fenêtre de Hanning · Fe = {current?.fft.sampling_rate?.toFixed(1) ?? "—"} Hz
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-[260px]">
              {fftChart.length < 2 ? (
                <div className="h-full flex items-center justify-center text-sm text-slate-400">
                  Accumulation des données en cours…
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={fftChart} margin={{ top: 5, right: 10, left: -10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                    <XAxis
                      dataKey="frequency" stroke="#cbd5e1" fontSize={10}
                      axisLine={false} tickLine={false}
                      label={{ value: "Fréquence (Hz)", position: "insideBottom", offset: -2, fontSize: 10, fill: "#94a3b8" }}
                    />
                    <YAxis stroke="#cbd5e1" fontSize={10} axisLine={false} tickLine={false}
                      label={{ value: "Amplitude", angle: -90, position: "insideLeft", offset: 15, fontSize: 10, fill: "#94a3b8" }}
                    />
                    <Tooltip
                      contentStyle={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: 6, fontSize: 11 }}
                      formatter={(v: any) => [Number(v).toFixed(6), "Amplitude"]}
                      labelFormatter={(v: any) => `${Number(v).toFixed(3)} Hz`}
                    />
                    {current && current.diagnosis.dominant_freq_hz > 0 && (
                      <ReferenceLine
                        x={current.diagnosis.dominant_freq_hz}
                        stroke="#ef4444" strokeDasharray="4 4"
                        label={{ value: `f_dom = ${current.diagnosis.dominant_freq_hz.toFixed(2)} Hz`, fontSize: 9, fill: "#ef4444", position: "top" }}
                      />
                    )}
                    <Bar dataKey="magnitude" fill="#8b5cf6" radius={[2, 2, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </CardContent>
        </Card>

        {/* History */}
        <Card className="bg-white border-slate-200 shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-slate-800">Historique des défauts</CardTitle>
            <CardDescription className="text-xs text-slate-500">20 derniers événements classifiés.</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <table className="w-full text-xs">
              <thead className="bg-slate-50">
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="text-left py-2 px-3 font-medium">Date</th>
                  <th className="text-left py-2 px-3 font-medium">Type de défaut</th>
                  <th className="text-left py-2 px-3 font-medium">Confiance</th>
                  <th className="text-left py-2 px-3 font-medium">Fréq. dominante</th>
                  <th className="text-left py-2 px-3 font-medium">Alerte</th>
                </tr>
              </thead>
              <tbody>
                {history.length === 0 ? (
                  <tr><td colSpan={5} className="py-8 text-center text-slate-400">Aucun défaut enregistré.</td></tr>
                ) : history.map(ev => {
                  const m = FAULT_META[ev.fault_type] ?? FAULT_META.unknown;
                  const d = new Date(ev.timestamp);
                  return (
                    <tr key={ev.id} className="border-b border-slate-100 hover:bg-slate-50">
                      <td className="py-2 px-3 text-slate-600 flex items-center gap-1">
                        <Clock className="w-3 h-3 text-slate-400" />
                        {d.toLocaleDateString('fr-FR')} {d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                      </td>
                      <td className="py-2 px-3">
                        <Badge variant="outline" className={`${m.color} ${m.border} ${m.bg}`}>
                          {m.label}
                        </Badge>
                      </td>
                      <td className="py-2 px-3 text-slate-700">{(ev.confidence * 100).toFixed(1)} %</td>
                      <td className="py-2 px-3 text-slate-700">{ev.dominant_freq_hz.toFixed(3)} Hz</td>
                      <td className="py-2 px-3 text-slate-500">#{ev.alert_id ?? "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-white border border-slate-200 rounded-lg p-3">
      <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wider mb-1">{label}</p>
      <p className="text-base font-semibold text-slate-900">{value}</p>
    </div>
  );
}
