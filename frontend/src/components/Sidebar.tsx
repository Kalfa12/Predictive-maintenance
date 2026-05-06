"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard, Activity, BrainCircuit, Timer, ClipboardList,
  Cpu, AlertTriangle, Stethoscope,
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

function NavLink({ item, active }: { item: NavItem; active: boolean }) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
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

function NavSection({ title, items, pathname }: { title: string; items: NavItem[]; pathname: string }) {
  return (
    <div>
      <p className="px-3 text-[10px] font-semibold text-slate-400 uppercase tracking-wider mb-1.5">
        {title}
      </p>
      <div className="space-y-1">
        {items.map((it) => (
          <NavLink key={it.href} item={it} active={pathname === it.href} />
        ))}
      </div>
    </div>
  );
}

export default function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="w-56 shrink-0 bg-white border-r border-slate-200 flex flex-col">
      <div className="px-5 py-5 border-b border-slate-100">
        <h2 className="text-sm font-bold text-slate-900 tracking-tight leading-tight">
          Maintenance<br />
          <span className="text-indigo-600">Prédictive IA</span>
        </h2>
        <p className="text-[10px] text-slate-400 mt-1">Plateforme Intégrée</p>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-5 overflow-y-auto">
        <NavSection title="Configuration" items={CONFIG_ITEMS} pathname={pathname} />
        <NavSection title="Supervision"   items={SUPERVISION_ITEMS} pathname={pathname} />
      </nav>

      <div className="px-5 py-4 border-t border-slate-100">
        <p className="text-[10px] text-slate-400">NASA CMAPSS FD001</p>
        <p className="text-[10px] text-slate-400">Industrie 4.0 · 2026</p>
      </div>
    </aside>
  );
}
