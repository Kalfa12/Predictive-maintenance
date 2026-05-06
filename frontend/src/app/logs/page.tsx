"use client";

import React, { useEffect, useState, useCallback } from "react";
import AppShell from "@/components/AppShell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ClipboardList, ShieldAlert, CheckCircle, Clock, AlertTriangle } from "lucide-react";
import axios from "axios";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

const FAULT_LABELS: Record<string, string> = {
  imbalance: "Déséquilibre",
  misalignment: "Désalignement",
  bearing: "Défaut de roulement",
  looseness: "Desserrage",
  unknown: "Indéterminé",
};

export default function LogsPage() {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchLogs = useCallback(async () => {
    try {
      const res = await axios.get(`${API}/api/v1/maintenance/logs`);
      setLogs(res.data);
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { fetchLogs(); }, [fetchLogs]);

  // Handle action status updates
  const handleActionUpdate = async (id: number, status: string) => {
    try {
      await axios.post(`${API}/api/v1/maintenance/action/${id}`, { status });
      fetchLogs(); // refresh logs
    } catch (e) { console.error(e); }
  };


  return (
    <AppShell>
      <div className="max-w-6xl mx-auto space-y-6">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
            <ClipboardList className="w-5 h-5 text-indigo-600" />
            Log & Maintenance
          </h2>
          <p className="text-xs text-slate-400">Historique des alertes AI et journal des interventions manuelles</p>
        </div>

        <Card className="bg-white border-slate-200 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2 border-b border-slate-100">
            <div>
              <CardTitle className="text-sm font-medium text-slate-800">Journal des Événements</CardTitle>
              <CardDescription className="text-xs text-slate-500">Toutes les alertes techniques et retours opérateurs</CardDescription>
            </div>
            <Button size="sm" variant="outline" className="text-xs h-7 gap-1" onClick={fetchLogs}>
               Actualiser
            </Button>
          </CardHeader>
          <CardContent className="p-0">
             {loading ? (
                <div className="text-sm text-slate-400 text-center py-20">Chargement du journal...</div>
             ) : logs.length === 0 ? (
                <div className="text-sm text-slate-400 text-center py-20">Aucun événement enregistré.</div>
             ) : (
                <div className="divide-y divide-slate-100">
                   {logs.map((log: any, index: number) => {
                      const isAlert = log.type === "alert";
                      
                      const date = log.timestamp ? new Date(log.timestamp) : null;
                      const dateStr = date ? date.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—';
                      const timeStr = date ? date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '—';


                      if (isAlert) {
                        return (
                          <div key={`${log.type}-${log.id}-${index}`} className="p-4 hover:bg-slate-50 transition-colors flex gap-4">
                             <div className="shrink-0 mt-1">
                                {log.alert_type === "Critical" ? (
                                   <div className="w-8 h-8 rounded-full bg-rose-100 flex items-center justify-center">
                                     <ShieldAlert className="w-4 h-4 text-rose-600" />
                                   </div>
                                ) : (
                                   <div className="w-8 h-8 rounded-full bg-amber-100 flex items-center justify-center">
                                      <AlertTriangle className="w-4 h-4 text-amber-600" />
                                   </div>
                                )}
                             </div>
                             <div className="flex-1">
                                <div className="flex items-start justify-between mb-1">
                                    <h4 className="text-sm font-medium text-slate-900">
                                       Alerte IA — {log.alert_type === "Critical" ? "Dégradation Critique" : "Avertissement Précocé"}
                                    </h4>
                                    <span className="text-xs text-slate-500 flex items-center gap-1">
                                      <Clock className="w-3 h-3" /> {dateStr} {timeStr}
                                    </span>
                                </div>
                                <p className="text-xs text-slate-600 mb-2">{log.recommended_action}</p>

                                <div className="flex items-center gap-3 flex-wrap">
                                   <span className="text-xs text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                                      RUL estimée: <span className="font-semibold text-slate-700">{log.rul_predicted} h</span>
                                   </span>
                                   {log.fault_type && log.fault_type !== "unknown" && (
                                      <Badge variant="outline" className="text-[10px] border-rose-200 text-rose-700 bg-rose-50">
                                         {FAULT_LABELS[log.fault_type] ?? log.fault_type}
                                      </Badge>
                                   )}
                                   
                                   {log.status === "Pending" ? (
                                      <div className="flex gap-2">
                                         <Button size="sm" className="h-6 text-[10px] bg-slate-900 hover:bg-slate-800" onClick={() => handleActionUpdate(log.id, "Approved")}>
                                            Planifier Action
                                         </Button>
                                         <Button size="sm" variant="outline" className="h-6 text-[10px]" onClick={() => handleActionUpdate(log.id, "Ignored")}>
                                            Ignorer
                                         </Button>
                                      </div>
                                   ) : (
                                      <Badge variant="outline" className={`text-[10px] font-normal ${
                                         log.status === "Approved" ? "border-emerald-200 text-emerald-700 bg-emerald-50" : "border-slate-200 text-slate-500 bg-slate-50"
                                      }`}>
                                         {log.status === "Approved" ? "Action Planifiée" : "Alerte Ignorée"}
                                      </Badge>
                                   )}
                                </div>
                             </div>
                          </div>
                        )
                      }
                      
                      // Feedback log
                      return (
                         <div key={`${log.type}-${log.id}-${index}`} className="p-4 hover:bg-slate-50 transition-colors flex gap-4 bg-slate-50/50">
                             <div className="shrink-0 mt-1">
                                 <div className="w-8 h-8 rounded-full bg-indigo-100 flex items-center justify-center">
                                    <CheckCircle className="w-4 h-4 text-indigo-600" />
                                 </div>
                             </div>
                             <div className="flex-1">
                                <div className="flex items-start justify-between mb-1">
                                    <h4 className="text-sm font-medium text-slate-900">
                                       Retour Opérateur
                                    </h4>
                                    <span className="text-xs text-slate-500 flex items-center gap-1">
                                      <Clock className="w-3 h-3" /> {dateStr} {timeStr}
                                    </span>
                                </div>
                                <p className="text-xs text-slate-700 italic border-l-2 border-indigo-200 pl-2 my-2">
                                   "{log.action_taken}"
                                </p>
                                <div className="flex items-center gap-2">
                                   <span className="text-[10px] text-slate-500">Précision du Modèle:</span>
                                   <Badge variant="outline" className={`text-[10px] ${
                                      log.model_feedback ? "border-emerald-200 text-emerald-700" : "border-rose-200 text-rose-700"
                                   }`}>
                                      {log.model_feedback ? "Vrai Positif (Conforme)" : "Faux Positif (Erreur)"}
                                   </Badge>
                                </div>
                             </div>
                         </div>
                      );

                   })}
                </div>
             )}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
