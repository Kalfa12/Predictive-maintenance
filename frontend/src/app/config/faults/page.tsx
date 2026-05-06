"use client";

import React from "react";
import AppShell from "@/components/AppShell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { AlertTriangle, Settings2, Waves, GitBranch, Cog, Anchor } from "lucide-react";
import Link from "next/link";

const FAULTS = [
  {
    key: "imbalance",
    label: "Déséquilibre",
    icon: Cog,
    color: "indigo",
    signature: "Pic dominant à 1×f₀",
    cause: "Balourd, masse mal répartie sur le rotor, accumulation de matière sur les pales.",
    inspection: "Équilibrage dynamique, contrôle visuel du rotor, mesure des amplitudes radiales.",
  },
  {
    key: "misalignment",
    label: "Désalignement",
    icon: GitBranch,
    color: "amber",
    signature: "Pic dominant à 2×f₀",
    cause: "Mauvais alignement des arbres entre moteur et machine entraînée.",
    inspection: "Alignement laser, contrôle des accouplements, mesure des amplitudes axiales.",
  },
  {
    key: "bearing",
    label: "Défaut de roulement",
    icon: Waves,
    color: "rose",
    signature: "Énergie large bande haute fréquence (≥ 5×f₀)",
    cause: "Usure, écaillage des pistes ou éléments roulants, défaut de lubrification.",
    inspection: "Endoscopie, analyse d'enveloppe, vérification de la lubrification.",
  },
  {
    key: "looseness",
    label: "Desserrage",
    icon: Anchor,
    color: "violet",
    signature: "Sous-harmonique 0.5×f₀ + bruit de fond",
    cause: "Fixation desserrée, jeu mécanique, ancrage insuffisant.",
    inspection: "Inspection des fixations, resserrage au couple, contrôle des supports.",
  },
];

const COLOR_CLASSES: Record<string, { bg: string; text: string; border: string }> = {
  indigo: { bg: "bg-indigo-50",  text: "text-indigo-700", border: "border-indigo-200" },
  amber:  { bg: "bg-amber-50",   text: "text-amber-700",  border: "border-amber-200" },
  rose:   { bg: "bg-rose-50",    text: "text-rose-700",   border: "border-rose-200" },
  violet: { bg: "bg-violet-50",  text: "text-violet-700", border: "border-violet-200" },
};

export default function FaultsConfigPage() {
  return (
    <AppShell>
      <div className="max-w-6xl mx-auto space-y-6">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-indigo-600" />
            Défauts & Seuils
          </h2>
          <p className="text-xs text-slate-400">
            Référentiel des quatre familles de défauts détectés à partir de l&apos;analyse spectrale (FFT) des vibrations.
          </p>
        </div>

        <Card className="bg-white border-slate-200 shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-slate-800">Principe de classification</CardTitle>
            <CardDescription className="text-xs text-slate-500">
              La fréquence fondamentale f₀ est calculée à partir de la vitesse de rotation de la machine (RPM / 60).
              L&apos;énergie spectrale concentrée dans certaines bandes caractéristiques permet d&apos;identifier le type de défaut.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-xs text-slate-600 space-y-1">
            <p>• Le moteur de classification s&apos;exécute uniquement lorsque l&apos;IsolationForest signale une anomalie.</p>
            <p>• La confiance retournée correspond à la part d&apos;énergie spectrale concentrée dans la bande du défaut identifié.</p>
            <p>• En dessous d&apos;un seuil de confiance (15 %), le défaut est noté <span className="font-medium">Indéterminé</span>.</p>
          </CardContent>
        </Card>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {FAULTS.map(f => {
            const Icon = f.icon;
            const c = COLOR_CLASSES[f.color];
            return (
              <Card key={f.key} className={`bg-white border-slate-200 shadow-sm ${c.border}`}>
                <CardHeader className="pb-2">
                  <div className="flex items-center gap-3">
                    <div className={`w-10 h-10 rounded-lg ${c.bg} flex items-center justify-center`}>
                      <Icon className={`w-5 h-5 ${c.text}`} />
                    </div>
                    <div>
                      <CardTitle className="text-sm font-semibold text-slate-900">{f.label}</CardTitle>
                      <Badge variant="outline" className={`text-[10px] mt-0.5 ${c.text} ${c.border} ${c.bg}`}>
                        {f.signature}
                      </Badge>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="text-xs text-slate-600 space-y-2">
                  <div>
                    <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Cause typique</p>
                    <p>{f.cause}</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Inspection recommandée</p>
                    <p>{f.inspection}</p>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>

        <Card className="bg-white border-slate-200 shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-slate-800 flex items-center gap-2">
              <Settings2 className="w-4 h-4 text-slate-400" /> Seuils d&apos;alarme
            </CardTitle>
            <CardDescription className="text-xs text-slate-500">
              Les seuils Avertissement / Critique de chaque capteur sont définis dans la page Capteurs.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link
              href="/config/sensors"
              className="inline-flex items-center gap-2 px-3 py-2 bg-indigo-50 text-indigo-700 text-xs font-medium rounded-lg hover:bg-indigo-100 transition-colors"
            >
              Aller à la configuration des capteurs →
            </Link>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
