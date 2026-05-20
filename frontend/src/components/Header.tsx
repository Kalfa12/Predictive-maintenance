"use client";

import { useStore } from "@/store/useStore";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Activity, AlertTriangle, RotateCcw, Zap, Menu } from "lucide-react";
import axios from "axios";
import { useMobileSidebar } from "@/components/Sidebar";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export default function Header() {
  const { isConnected, faultMode } = useStore();
  const { setOpen } = useMobileSidebar();

  const handleFaultInject = async () => {
    await axios.post(`${API}/api/v1/demo/inject-fault`);
  };

  const handleReset = async () => {
    await axios.post(`${API}/api/v1/demo/reset`);
  };

  return (
    <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3 flex justify-between items-center gap-3 shrink-0">
      <div className="flex items-center gap-3 min-w-0">
        <button
          onClick={() => setOpen(true)}
          aria-label="Ouvrir le menu"
          className="md:hidden p-2 -ml-2 rounded-lg hover:bg-slate-100 text-slate-600 shrink-0"
        >
          <Menu className="w-5 h-5" />
        </button>
        <div className="min-w-0">
          <h1 className="text-sm sm:text-base font-semibold text-slate-900 truncate">
            Hub de Maintenance Prédictive
          </h1>
          <p className="hidden sm:block text-[11px] text-slate-400">
            Compresseur industriel · Surveillance temps réel
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        {faultMode ? (
          <Button
            size="sm"
            variant="outline"
            className="gap-1.5 border-slate-200 text-slate-700 hover:bg-slate-50 text-xs"
            onClick={handleReset}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Réinitialiser</span>
          </Button>
        ) : (
          <Button
            size="sm"
            className="gap-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs"
            onClick={handleFaultInject}
          >
            <Zap className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Simuler Panne</span>
          </Button>
        )}
        {faultMode && (
          <Badge
            variant="outline"
            className="border-rose-300 text-rose-600 bg-rose-50 animate-pulse text-xs hidden sm:inline-flex"
          >
            <AlertTriangle className="w-3 h-3 mr-1" />
            Mode Panne
          </Badge>
        )}
        <Badge
          variant="outline"
          className={`px-2 sm:px-3 py-1 text-xs font-medium ${
            isConnected
              ? "border-emerald-200 text-emerald-700 bg-emerald-50"
              : "border-slate-200 text-slate-500 bg-white"
          }`}
        >
          <Activity className="w-3.5 h-3.5 sm:mr-1.5" />
          <span className="hidden sm:inline">{isConnected ? "En Ligne" : "Déconnecté"}</span>
        </Badge>
      </div>
    </header>
  );
}
