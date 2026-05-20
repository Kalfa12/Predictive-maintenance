"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard, Activity, BrainCircuit, Timer, ClipboardList,
  Cpu, AlertTriangle, Stethoscope, X,
} from "lucide-react";

type NavItem = { href: string; label: string; icon: React.ComponentType<{ className?: string }> };

const CONFIG_ITEMS: NavItem[] = [
  { href: "/config/sensors", label: "Capteurs",         icon: Cpu },
  { href: "/config/faults",  label: "Défauts & Seuils", icon: AlertTriangle },
  { href: "/config/models",  label: "Modèles IA",       icon: BrainCircuit },
];

const SUPERVISION_ITEMS: NavItem[] = [
  { href: "/",           label: "Vue Globale",        icon: LayoutDashboard },
  { href: "/monitoring", label: "Analyse Vibratoire", icon: Activity },
  { href: "/diagnosis",  label: "Diagnostic",         icon: Stethoscope },
  { href: "/pronostic",  label: "Pronostic & RUL",    icon: Timer },
  { href: "/logs",       label: "Journal",            icon: ClipboardList },
];

interface MobileSidebarCtx {
  open: boolean;
  setOpen: (v: boolean) => void;
}
const Ctx = createContext<MobileSidebarCtx>({ open: false, setOpen: () => {} });
export const useMobileSidebar = () => useContext(Ctx);

export function MobileSidebarProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return <Ctx.Provider value={{ open, setOpen }}>{children}</Ctx.Provider>;
}

function NavLink({ item, active, onClick }: { item: NavItem; active: boolean; onClick?: () => void }) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      onClick={onClick}
      className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-all duration-150 ${
        active
          ? "bg-indigo-50 text-indigo-700 shadow-sm"
          : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
      }`}
    >
      <Icon className={`w-4 h-4 ${active ? "text-indigo-600" : "text-slate-400"}`} />
      {item.label}
    </Link>
  );
}

function NavSection({ title, items, pathname, onNav }: {
  title: string; items: NavItem[]; pathname: string; onNav?: () => void;
}) {
  return (
    <div>
      <p className="px-3 text-[10px] font-semibold text-slate-400 uppercase tracking-wider mb-1.5">
        {title}
      </p>
      <div className="space-y-1">
        {items.map((it) => (
          <NavLink key={it.href} item={it} active={pathname === it.href} onClick={onNav} />
        ))}
      </div>
    </div>
  );
}

function SidebarContent({ onNav }: { onNav?: () => void }) {
  const pathname = usePathname();
  return (
    <>
      <div className="px-5 py-5 border-b border-slate-100 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-bold text-slate-900 tracking-tight leading-tight">
            Maintenance<br />
            <span className="text-indigo-600">Prédictive IA</span>
          </h2>
          <p className="text-[10px] text-slate-400 mt-1">Plateforme Intégrée</p>
        </div>
        {onNav && (
          <button
            onClick={onNav}
            aria-label="Fermer le menu"
            className="md:hidden p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <nav className="flex-1 px-3 py-4 space-y-5 overflow-y-auto">
        <NavSection title="Configuration" items={CONFIG_ITEMS} pathname={pathname} onNav={onNav} />
        <NavSection title="Supervision"   items={SUPERVISION_ITEMS} pathname={pathname} onNav={onNav} />
      </nav>

      <div className="px-5 py-4 border-t border-slate-100">
        <p className="text-[10px] text-slate-400">NASA CMAPSS FD001</p>
        <p className="text-[10px] text-slate-400">Industrie 4.0 · 2026</p>
      </div>
    </>
  );
}

export default function Sidebar() {
  const { open, setOpen } = useMobileSidebar();

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, setOpen]);

  return (
    <>
      {/* Desktop sidebar — always visible */}
      <aside className="hidden md:flex w-56 shrink-0 bg-white border-r border-slate-200 flex-col">
        <SidebarContent />
      </aside>

      {/* Mobile drawer */}
      {open && (
        <div className="md:hidden fixed inset-0 z-40 flex" role="dialog" aria-modal="true">
          <div
            className="absolute inset-0 bg-slate-900/50"
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-64 max-w-[80vw] bg-white border-r border-slate-200 flex flex-col shadow-xl">
            <SidebarContent onNav={() => setOpen(false)} />
          </aside>
        </div>
      )}
    </>
  );
}
