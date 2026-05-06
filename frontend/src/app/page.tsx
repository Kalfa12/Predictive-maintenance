"use client";

import React, { useEffect, useState, useCallback } from "react";
import AppShell from "@/components/AppShell";
import { useStore } from "@/store/useStore";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Power, CheckCircle, Cpu, ShieldAlert, TrendingDown, Wrench,
} from "lucide-react";
import axios from "axios";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

/* ── Gauge Component ── */
function HealthGauge({ value }: { value: number }) {
  const angle = -135 + (value / 100) * 270;
  const color = value >= 80 ? "#10b981" : value >= 50 ? "#f59e0b" : "#ef4444";
  const label = value >= 80 ? "Optimal" : value >= 50 ? "Dégradé" : "Critique";

  return (
    <div className="flex flex-col items-center">
      <svg viewBox="0 0 120 80" className="w-40 h-28">
        <path d="M 15 75 A 50 50 0 1 1 105 75" fill="none" stroke="#e2e8f0" strokeWidth="10" strokeLinecap="round" />
        <path
          d="M 15 75 A 50 50 0 1 1 105 75"
          fill="none" stroke={color} strokeWidth="10" strokeLinecap="round"
          strokeDasharray={`${(value / 100) * 157} 157`}
        />
        <line
          x1="60" y1="65" x2="60" y2="28"
          stroke="#334155" strokeWidth="2" strokeLinecap="round"
          transform={`rotate(${angle - 90}, 60, 65)`}
        />
        <circle cx="60" cy="65" r="4" fill="#334155" />
        <text x="60" y="78" textAnchor="middle" fontSize="12" fontWeight="bold" fill={color}>{value}%</text>
      </svg>
      <span className="text-xs font-semibold mt-1" style={{ color }}>{label}</span>
    </div>
  );
}

/* ── Machine Status Card ── */
function MachineCard({ name, health, status, rul }: {
  name: string; health: number; status: string; rul: number;
}) {
  const dotColor = health >= 80 ? "bg-emerald-500" : health >= 50 ? "bg-amber-500" : "bg-rose-500";

  return (
    <Card className="bg-white border-slate-200 shadow-sm">
      <CardContent className="p-4">
        <div className="flex items-center gap-3 mb-3">
          <div className={`w-3 h-3 rounded-full ${dotColor} shadow-sm`} />
          <span className="text-sm font-medium text-slate-800">{name}</span>
        </div>
        <div className="grid grid-cols-3 gap-2 text-center">
          <div>
            <p className="text-lg font-semibold text-slate-900">{health}%</p>
            <p className="text-[10px] text-slate-400">Santé</p>
          </div>
          <div>
            <p className="text-lg font-semibold text-slate-900">{rul}h</p>
            <p className="text-[10px] text-slate-400">RUL</p>
          </div>
          <div>
            <Badge variant="outline" className={`text-[10px] ${
              status === "Optimal" ? "border-emerald-200 text-emerald-700 bg-emerald-50" :
              status === "Dégradé" ? "border-amber-200 text-amber-700 bg-amber-50" :
              "border-rose-200 text-rose-700 bg-rose-50"
            }`}>
              {status}
            </Badge>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

/* ── Main Page ── */
export default function AccueilPage() {
  const { rul, faultMode } = useStore();
  const [kpis, setKpis] = useState<any>(null);
  const [compressorStatus, setCompressorStatus] = useState<any>(null);
  const [actions, setActions] = useState<any[]>([]);

  const fetchAll = useCallback(async () => {
    try {
      const [kpiRes, statusRes, actionsRes] = await Promise.all([
        axios.get(`${API}/api/v1/kpis`),
        axios.get(`${API}/api/v1/compressor/status`),
        axios.get(`${API}/api/v1/maintenance/actions`),
      ]);
      setKpis(kpiRes.data);
      setCompressorStatus(statusRes.data);
      setActions(actionsRes.data);
    } catch (e) { console.error("Fetch error:", e); }
  }, []);

  useEffect(() => { fetchAll(); }, [fetchAll]);
  useEffect(() => {
    const iv = setInterval(fetchAll, 8000);
    return () => clearInterval(iv);
  }, [fetchAll]);

  const healthScore = compressorStatus?.health_score ?? 100;
  const displayRul = rul ?? compressorStatus?.rul ?? 4800;

  return (
    <AppShell>
      <div className="max-w-6xl mx-auto space-y-6">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Vue Globale</h2>
          <p className="text-xs text-slate-400">État de santé de toutes les machines</p>
        </div>

        {/* ── Machine Status Grid (pastilles Vert/Rouge) ── */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <MachineCard
            name="Compresseur C-01"
            health={Math.round(healthScore)}
            status={compressorStatus?.status ?? "Optimal"}
            rul={displayRul}
          />
          <MachineCard name="Turbine T-02" health={92} status="Optimal" rul={3200} />
          <MachineCard name="Pompe P-03" health={74} status="Dégradé" rul={1800} />
          <MachineCard name="Moteur M-04" health={88} status="Optimal" rul={4100} />
        </div>

        {/* ── KPIs + Health Gauge ── */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          <Card className="bg-white border-slate-200 shadow-sm col-span-2 lg:col-span-1 flex items-center justify-center">
            <CardContent className="py-4">
              <HealthGauge value={Math.round(healthScore)} />
            </CardContent>
          </Card>

          <Card className="bg-white border-slate-200 shadow-sm">
            <CardHeader className="pb-1 pt-4 px-4">
              <CardTitle className="text-[10px] font-medium text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5" /> RUL Estimée
              </CardTitle>
            </CardHeader>
            <CardContent className="px-4 pb-4">
              <div className={`text-2xl font-semibold ${faultMode ? "text-rose-600" : "text-slate-900"}`}>
                {displayRul} h
              </div>
              <p className="text-[10px] text-slate-400 mt-0.5">Avant maintenance</p>
            </CardContent>
          </Card>

          <Card className="bg-white border-slate-200 shadow-sm">
            <CardHeader className="pb-1 pt-4 px-4">
              <CardTitle className="text-[10px] font-medium text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                <Power className="w-3.5 h-3.5" /> Disponibilité
              </CardTitle>
            </CardHeader>
            <CardContent className="px-4 pb-4">
              <div className="text-2xl font-semibold text-slate-900">{kpis?.asset_availability ?? 98.5}%</div>
              <p className="text-[10px] text-emerald-600 mt-0.5">↑ +2.4% ce mois</p>
            </CardContent>
          </Card>

          <Card className="bg-white border-slate-200 shadow-sm">
            <CardHeader className="pb-1 pt-4 px-4">
              <CardTitle className="text-[10px] font-medium text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                <TrendingDown className="w-3.5 h-3.5" /> Réduction Risque
              </CardTitle>
            </CardHeader>
            <CardContent className="px-4 pb-4">
              <div className="text-2xl font-semibold text-slate-900">{kpis?.risk_reduction ?? 45.2}%</div>
              <p className="text-[10px] text-slate-400 mt-0.5">Pannes évitées</p>
            </CardContent>
          </Card>

          <Card className="bg-white border-slate-200 shadow-sm">
            <CardHeader className="pb-1 pt-4 px-4">
              <CardTitle className="text-[10px] font-medium text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                <CheckCircle className="w-3.5 h-3.5" /> Gains Récupérés
              </CardTitle>
            </CardHeader>
            <CardContent className="px-4 pb-4">
              <div className="text-2xl font-semibold text-slate-900">
                €{kpis?.revenue_recovery ? Number(kpis.revenue_recovery).toLocaleString("fr-FR") : "45 000"}
              </div>
              <p className="text-[10px] text-slate-400 mt-0.5">Optimisation coûts</p>
            </CardContent>
          </Card>
        </div>

        {/* ── Recent Alerts Summary ── */}
        <Card className="bg-white border-slate-200 shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-slate-800 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-slate-400" />
              Dernières Alertes
            </CardTitle>
          </CardHeader>
          <CardContent>
            {actions.length === 0 ? (
              <p className="text-sm text-slate-400 text-center py-6">Aucune alerte récente</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {actions.slice(0, 5).map((a: any) => (
                  <div key={a.id} className="flex items-center justify-between py-2.5">
                    <div className="flex items-center gap-3">
                      <div className={`w-2 h-2 rounded-full ${
                        a.alert_type === "Critical" ? "bg-rose-500" : "bg-amber-500"
                      }`} />
                      <span className="text-xs text-slate-700">{a.recommended_action}</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-[10px] text-slate-400">RUL: {a.rul_predicted}h</span>
                      <Badge variant="outline" className={`text-[10px] ${
                        a.status === "Approved" ? "border-emerald-200 text-emerald-700" :
                        a.status === "Pending" ? "border-amber-200 text-amber-700" :
                        "border-slate-200 text-slate-500"
                      }`}>
                        {a.status === "Approved" ? "Planifié" : a.status === "Pending" ? "En attente" : "Ignoré"}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
