"use client";

import React from "react";
import { useStore } from "@/store/useStore";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Activity, AlertTriangle, RotateCcw, Zap } from "lucide-react";
import axios from "axios";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export default function Header() {
  const { isConnected, faultMode } = useStore();

  const handleFaultInject = async () => {
    await axios.post(`${API}/api/v1/demo/inject-fault`);
  };

  const handleReset = async () => {
    await axios.post(`${API}/api/v1/demo/reset`);
  };

  return (
    <header className="bg-white border-b border-slate-200 px-6 py-3 flex justify-between items-center shrink-0">
      <div>
        <h1 className="text-base font-semibold text-slate-900">
          Hub de Maintenance Prédictive
        </h1>
        <p className="text-[11px] text-slate-400">
          Compresseur industriel · Surveillance temps réel
        </p>
      </div>
      <div className="flex items-center gap-3">
        {faultMode ? (
          <Button
            size="sm"
            variant="outline"
            className="gap-1.5 border-slate-200 text-slate-700 hover:bg-slate-50 text-xs"
            onClick={handleReset}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Réinitialiser
          </Button>
        ) : (
          <Button
            size="sm"
            className="gap-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs"
            onClick={handleFaultInject}
          >
            <Zap className="w-3.5 h-3.5" />
            Simuler Panne
          </Button>
        )}
        {faultMode && (
          <Badge
            variant="outline"
            className="border-rose-300 text-rose-600 bg-rose-50 animate-pulse text-xs"
          >
            <AlertTriangle className="w-3 h-3 mr-1" />
            Mode Panne
          </Badge>
        )}
        <Badge
          variant="outline"
          className={`px-3 py-1 text-xs font-medium ${
            isConnected
              ? "border-emerald-200 text-emerald-700 bg-emerald-50"
              : "border-slate-200 text-slate-500 bg-white"
          }`}
        >
          <Activity className="w-3.5 h-3.5 mr-1.5" />
          {isConnected ? "En Ligne" : "Déconnecté"}
        </Badge>
      </div>
    </header>
  );
}
