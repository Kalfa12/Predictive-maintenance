"use client";

import React, { useEffect, useState, useCallback } from "react";
import AppShell from "@/components/AppShell";
import { useStore } from "@/store/useStore";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Legend, ReferenceLine,
  BarChart, Bar,
} from "recharts";
import { Activity, BarChart3, AlertTriangle } from "lucide-react";
import axios from "axios";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

/* ── Stat Card ── */
function StatCard({ label, value, unit, color }: {
  label: string; value: number | string; unit: string; color: string;
}) {
  return (
    <div className="bg-white border border-slate-200 rounded-lg p-3 shadow-sm">
      <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wider mb-1">{label}</p>
      <div className="flex items-baseline gap-1">
        <span className="text-xl font-semibold" style={{ color }}>{value}</span>
        <span className="text-[10px] text-slate-400">{unit}</span>
      </div>
    </div>
  );
}

const FAULT_LABELS: Record<string, string> = {
  imbalance: "Déséquilibre",
  misalignment: "Désalignement",
  bearing: "Défaut de roulement",
  looseness: "Desserrage",
  unknown: "Indéterminé",
};

export default function MonitoringPage() {
  const { telemetryHistory, statistics, faultMode, fault } = useStore();
  const [fftData, setFftData] = useState<{
    frequencies: number[];
    magnitudes: number[];
    n_samples?: number;
    sampling_rate?: number;
  } | null>(null);

  const fetchFFT = useCallback(async () => {
    try {
      const res = await axios.get(`${API}/api/v1/sensor/fft`);
      setFftData(res.data);
    } catch (_) {}
  }, []);

  useEffect(() => { fetchFFT(); }, [fetchFFT]);
  useEffect(() => {
    const iv = setInterval(fetchFFT, 5000);
    return () => clearInterval(iv);
  }, [fetchFFT]);

  // Transform FFT data for recharts
  const fftChartData = fftData?.frequencies?.map((freq, i) => ({
    frequency: freq,
    magnitude: fftData.magnitudes[i] ?? 0,
  })) ?? [];

  const vibStats = statistics?.vibration;
  const tempStats = statistics?.temperature;
  const pressStats = statistics?.pressure;

  return (
    <AppShell>
      <div className="max-w-6xl mx-auto space-y-6">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Monitoring Signal</h2>
          <p className="text-xs text-slate-400">Analyse vibratoire, spectre FFT et indicateurs capteurs</p>
        </div>

        {/* ── Statistical Indicators ── */}
        <div>
          <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3 flex items-center gap-2">
            <BarChart3 className="w-3.5 h-3.5" /> Indicateurs Statistiques — Vibrations
          </h3>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <StatCard label="RMS" value={vibStats?.rms?.toFixed(4) ?? "—"} unit="in/s" color="#8b5cf6" />
            <StatCard label="Kurtosis" value={vibStats?.kurtosis?.toFixed(2) ?? "—"} unit="" color="#0ea5e9" />
            <StatCard label="Peak-to-Peak" value={vibStats?.peak_to_peak?.toFixed(4) ?? "—"} unit="in/s" color="#f59e0b" />
            <StatCard label="Facteur de Crête" value={vibStats?.crest_factor?.toFixed(2) ?? "—"} unit="" color="#ef4444" />
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div>
            <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">
              Indicateurs — Température
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <StatCard label="RMS" value={tempStats?.rms?.toFixed(2) ?? "—"} unit="°C" color="#ef4444" />
              <StatCard label="Kurtosis" value={tempStats?.kurtosis?.toFixed(2) ?? "—"} unit="" color="#0ea5e9" />
              <StatCard label="Peak-to-Peak" value={tempStats?.peak_to_peak?.toFixed(2) ?? "—"} unit="°C" color="#f59e0b" />
              <StatCard label="Facteur de Crête" value={tempStats?.crest_factor?.toFixed(2) ?? "—"} unit="" color="#8b5cf6" />
            </div>
          </div>
          <div>
            <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">
              Indicateurs — Pression
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <StatCard label="RMS" value={pressStats?.rms?.toFixed(2) ?? "—"} unit="psi" color="#64748b" />
              <StatCard label="Kurtosis" value={pressStats?.kurtosis?.toFixed(2) ?? "—"} unit="" color="#0ea5e9" />
              <StatCard label="Peak-to-Peak" value={pressStats?.peak_to_peak?.toFixed(2) ?? "—"} unit="psi" color="#f59e0b" />
              <StatCard label="Facteur de Crête" value={pressStats?.crest_factor?.toFixed(2) ?? "—"} unit="" color="#8b5cf6" />
            </div>
          </div>
        </div>

        {/* ── Real-time Telemetry Chart ── */}
        <Card className="bg-white border-slate-200 shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-slate-800 flex items-center gap-2">
              <Activity className="w-4 h-4 text-slate-400" />
              Données Télémétriques en Temps Réel
            </CardTitle>
            <CardDescription className="text-slate-400 text-xs">
              Température, Pression et Vibrations — mise à jour toutes les 500ms
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-[280px]">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={telemetryHistory} margin={{ top: 5, right: 10, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                  <XAxis
                    dataKey="timestamp"
                    stroke="#cbd5e1"
                    tickFormatter={v => new Date(v).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
                    fontSize={10} axisLine={false} tickLine={false} tickMargin={8}
                  />
                  <YAxis yAxisId="l" stroke="#cbd5e1" fontSize={10} axisLine={false} tickLine={false} />
                  <YAxis yAxisId="r" orientation="right" stroke="#cbd5e1" fontSize={10} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: 6, fontSize: 11 }}
                    labelFormatter={v => new Date(v).toLocaleTimeString()}
                  />
                  <Legend wrapperStyle={{ fontSize: 11, paddingTop: 12 }} iconType="circle" />
                  {faultMode && <ReferenceLine yAxisId="l" y={125} stroke="#ef4444" strokeDasharray="4 4" label={{ value: "Seuil Critique", fontSize: 9, fill: "#ef4444" }} />}
                  <Line yAxisId="l" type="monotone" dataKey="pressure" name="Pression (psi)" stroke="#64748b" strokeWidth={2} dot={false} isAnimationActive={false} />
                  <Line yAxisId="r" type="monotone" dataKey="temperature" name="Température (°C)" stroke="#ef4444" strokeWidth={2} dot={false} isAnimationActive={false} />
                  <Line yAxisId="l" type="monotone" dataKey="vibration" name="Vibration (in/s)" stroke="#0ea5e9" strokeWidth={2} dot={false} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* ── FFT Spectrum ── */}
        <Card className="bg-white border-slate-200 shadow-sm">
          <CardHeader className="pb-2">
            <div className="flex items-start justify-between">
              <div>
                <CardTitle className="text-sm font-medium text-slate-800">
                  Spectre FFT — Analyse Fréquentielle des Vibrations
                </CardTitle>
                <CardDescription className="text-slate-400 text-xs">
                  Transformée de Fourier rapide · Fenêtre de Hanning · {fftData?.n_samples ?? 0} échantillons · Fe = {fftData?.sampling_rate ?? 2} Hz
                </CardDescription>
              </div>
              {fault && fault.fault_type !== "unknown" && (
                <Badge variant="outline" className="border-rose-200 text-rose-700 bg-rose-50 gap-1">
                  <AlertTriangle className="w-3 h-3" />
                  Type de défaut : {FAULT_LABELS[fault.fault_type] ?? fault.fault_type}
                  <span className="ml-1 text-[10px] text-slate-500">({(fault.confidence * 100).toFixed(0)} %)</span>
                </Badge>
              )}
            </div>
          </CardHeader>
          <CardContent>
            <div className="h-[220px]">
              {fftChartData.length < 2 ? (
                <div className="h-full flex items-center justify-center text-sm text-slate-400">
                  Accumulation des données en cours… (~30 secondes)
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={fftChartData} margin={{ top: 5, right: 10, left: -10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                    <XAxis
                      dataKey="frequency"
                      stroke="#cbd5e1" fontSize={10}
                      axisLine={false} tickLine={false}
                      label={{ value: "Fréquence (Hz)", position: "insideBottom", offset: -2, fontSize: 10, fill: "#94a3b8" }}
                    />
                    <YAxis
                      stroke="#cbd5e1" fontSize={10}
                      axisLine={false} tickLine={false}
                      label={{ value: "Amplitude", angle: -90, position: "insideLeft", offset: 15, fontSize: 10, fill: "#94a3b8" }}
                    />
                    <Tooltip
                      contentStyle={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: 6, fontSize: 11 }}
                      formatter={(v: any) => [Number(v).toFixed(6), "Amplitude"]}
                      labelFormatter={(v: any) => `${Number(v).toFixed(3)} Hz`}
                    />
                    <Bar dataKey="magnitude" fill="#8b5cf6" radius={[2, 2, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </CardContent>
        </Card>

        {/* ── Sensor Thresholds Reference ── */}
        <Card className="bg-white border-slate-200 shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-slate-800">Seuils de Référence Capteurs</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200">
                    <th className="text-left py-2 px-3 text-slate-500 font-medium">Capteur</th>
                    <th className="text-center py-2 px-3 text-emerald-600 font-medium">Normal</th>
                    <th className="text-center py-2 px-3 text-amber-600 font-medium">Avertissement</th>
                    <th className="text-center py-2 px-3 text-rose-600 font-medium">Critique</th>
                  </tr>
                </thead>
                <tbody className="text-slate-700">
                  <tr className="border-b border-slate-100">
                    <td className="py-2 px-3 font-medium">Température (°C)</td>
                    <td className="py-2 px-3 text-center">72 – 95</td>
                    <td className="py-2 px-3 text-center">95 – 105</td>
                    <td className="py-2 px-3 text-center">&gt; 105</td>
                  </tr>
                  <tr className="border-b border-slate-100">
                    <td className="py-2 px-3 font-medium">Vibration (in/s)</td>
                    <td className="py-2 px-3 text-center">0.05 – 0.15</td>
                    <td className="py-2 px-3 text-center">0.15 – 0.30</td>
                    <td className="py-2 px-3 text-center">&gt; 0.30</td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 font-medium">Pression (psi)</td>
                    <td className="py-2 px-3 text-center">102 – 124</td>
                    <td className="py-2 px-3 text-center">95 – 102 / 124 – 130</td>
                    <td className="py-2 px-3 text-center">&lt; 95 / &gt; 130</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
