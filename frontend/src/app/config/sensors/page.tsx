"use client";

import React, { useEffect, useState, useCallback } from "react";
import AppShell from "@/components/AppShell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Cpu, Plus, Trash2, Save, Factory, Pencil } from "lucide-react";
import axios from "axios";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

interface Machine {
  id: number;
  name: string;
  location: string;
  rpm: number;
  enabled: boolean;
}

interface Sensor {
  id: number;
  name: string;
  sensor_type: "temperature" | "pressure" | "vibration" | string;
  machine_id: number | null;
  enabled: boolean;
  sampling_rate_hz: number;
  warning_threshold: number;
  critical_threshold: number;
}

const TYPE_UNITS: Record<string, string> = {
  temperature: "°C",
  pressure: "psi",
  vibration: "in/s",
};

const TYPE_LABELS: Record<string, string> = {
  temperature: "Température",
  pressure: "Pression",
  vibration: "Vibration",
};

export default function SensorsConfigPage() {
  const [machines, setMachines] = useState<Machine[]>([]);
  const [sensors, setSensors] = useState<Sensor[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddSensor, setShowAddSensor] = useState(false);
  const [showAddMachine, setShowAddMachine] = useState(false);
  const [editingSensorId, setEditingSensorId] = useState<number | null>(null);
  const [draftSensor, setDraftSensor] = useState<Partial<Sensor> | null>(null);

  const fetchAll = useCallback(async () => {
    try {
      const [m, s] = await Promise.all([
        axios.get(`${API}/api/v1/config/machines`),
        axios.get(`${API}/api/v1/config/sensors`),
      ]);
      setMachines(m.data);
      setSensors(s.data);
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  const startEdit = (s: Sensor) => {
    setEditingSensorId(s.id);
    setDraftSensor({ ...s });
  };

  const cancelEdit = () => {
    setEditingSensorId(null);
    setDraftSensor(null);
  };

  const saveSensor = async () => {
    if (!editingSensorId || !draftSensor) return;
    try {
      await axios.patch(`${API}/api/v1/config/sensors/${editingSensorId}`, draftSensor);
      await fetchAll();
      cancelEdit();
    } catch (e) { console.error(e); }
  };

  const toggleSensor = async (s: Sensor) => {
    try {
      await axios.patch(`${API}/api/v1/config/sensors/${s.id}`, { enabled: !s.enabled });
      await fetchAll();
    } catch (e) { console.error(e); }
  };

  const deleteSensor = async (id: number) => {
    if (!confirm("Supprimer ce capteur ?")) return;
    try {
      await axios.delete(`${API}/api/v1/config/sensors/${id}`);
      await fetchAll();
    } catch (e) { console.error(e); }
  };

  const addSensor = async (form: any) => {
    try {
      await axios.post(`${API}/api/v1/config/sensors`, {
        ...form,
        sampling_rate_hz: parseFloat(form.sampling_rate_hz),
        warning_threshold: parseFloat(form.warning_threshold),
        critical_threshold: parseFloat(form.critical_threshold),
        machine_id: form.machine_id ? parseInt(form.machine_id) : null,
      });
      await fetchAll();
      setShowAddSensor(false);
    } catch (e) { console.error(e); }
  };

  const addMachine = async (form: any) => {
    try {
      await axios.post(`${API}/api/v1/config/machines`, {
        ...form,
        rpm: parseFloat(form.rpm),
        enabled: true,
      });
      await fetchAll();
      setShowAddMachine(false);
    } catch (e) { console.error(e); }
  };

  const updateMachineRpm = async (m: Machine, rpm: number) => {
    try {
      await axios.patch(`${API}/api/v1/config/machines/${m.id}`, { rpm });
      await fetchAll();
    } catch (e) { console.error(e); }
  };

  const deleteMachine = async (id: number) => {
    if (!confirm("Supprimer cette machine et ses capteurs ?")) return;
    try {
      await axios.delete(`${API}/api/v1/config/machines/${id}`);
      await fetchAll();
    } catch (e) { console.error(e); }
  };

  const machineName = (id: number | null) =>
    machines.find(m => m.id === id)?.name ?? "—";

  return (
    <AppShell>
      <div className="max-w-6xl mx-auto space-y-6">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
            <Cpu className="w-5 h-5 text-indigo-600" />
            Configuration des Capteurs
          </h2>
          <p className="text-xs text-slate-400">
            Déclarer les machines, déclarer les capteurs, et définir les fréquences d&apos;acquisition et seuils d&apos;alarme.
          </p>
        </div>

        {/* Machines */}
        <Card className="bg-white border-slate-200 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2 border-b border-slate-100">
            <div>
              <CardTitle className="text-sm font-medium text-slate-800 flex items-center gap-2">
                <Factory className="w-4 h-4 text-slate-400" /> Machines supervisées
              </CardTitle>
              <CardDescription className="text-xs text-slate-500">
                Vitesse de rotation utilisée pour le calcul des fréquences caractéristiques (1×, 2×, 0.5×).
              </CardDescription>
            </div>
            <Button size="sm" className="text-xs h-7 gap-1" onClick={() => setShowAddMachine(true)}>
              <Plus className="w-3 h-3" /> Ajouter
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            {loading ? (
              <div className="text-sm text-slate-400 text-center py-10">Chargement…</div>
            ) : (
              <table className="w-full text-xs">
                <thead className="bg-slate-50">
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="text-left py-2 px-3 font-medium">Nom</th>
                    <th className="text-left py-2 px-3 font-medium">Emplacement</th>
                    <th className="text-left py-2 px-3 font-medium">Vitesse (RPM)</th>
                    <th className="text-left py-2 px-3 font-medium">État</th>
                    <th className="text-right py-2 px-3 font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {machines.length === 0 && (
                    <tr><td colSpan={5} className="py-8 text-center text-slate-400">Aucune machine</td></tr>
                  )}
                  {machines.map(m => (
                    <tr key={m.id} className="border-b border-slate-100 hover:bg-slate-50">
                      <td className="py-2 px-3 font-medium text-slate-800">{m.name}</td>
                      <td className="py-2 px-3 text-slate-600">{m.location || "—"}</td>
                      <td className="py-2 px-3">
                        <input
                          type="number"
                          defaultValue={m.rpm}
                          onBlur={(e) => {
                            const v = parseFloat(e.target.value);
                            if (!isNaN(v) && v !== m.rpm) updateMachineRpm(m, v);
                          }}
                          className="w-24 px-2 py-1 border border-slate-200 rounded text-xs"
                        />
                      </td>
                      <td className="py-2 px-3">
                        <Badge variant="outline" className={m.enabled ? "border-emerald-200 text-emerald-700 bg-emerald-50" : "border-slate-200 text-slate-500 bg-slate-50"}>
                          {m.enabled ? "Active" : "Inactive"}
                        </Badge>
                      </td>
                      <td className="py-2 px-3 text-right">
                        <Button size="sm" variant="ghost" className="h-6 text-[10px] text-rose-600" onClick={() => deleteMachine(m.id)}>
                          <Trash2 className="w-3 h-3" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>

        {/* Sensors */}
        <Card className="bg-white border-slate-200 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2 border-b border-slate-100">
            <div>
              <CardTitle className="text-sm font-medium text-slate-800 flex items-center gap-2">
                <Cpu className="w-4 h-4 text-slate-400" /> Capteurs
              </CardTitle>
              <CardDescription className="text-xs text-slate-500">
                Fréquence d&apos;échantillonnage et seuils d&apos;avertissement / critique par capteur.
              </CardDescription>
            </div>
            <Button size="sm" className="text-xs h-7 gap-1" onClick={() => setShowAddSensor(true)}>
              <Plus className="w-3 h-3" /> Ajouter capteur
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            {loading ? (
              <div className="text-sm text-slate-400 text-center py-10">Chargement…</div>
            ) : (
              <table className="w-full text-xs">
                <thead className="bg-slate-50">
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="text-left py-2 px-3 font-medium">Nom</th>
                    <th className="text-left py-2 px-3 font-medium">Type</th>
                    <th className="text-left py-2 px-3 font-medium">Machine</th>
                    <th className="text-left py-2 px-3 font-medium">Fréq. (Hz)</th>
                    <th className="text-left py-2 px-3 font-medium">Avertissement</th>
                    <th className="text-left py-2 px-3 font-medium">Critique</th>
                    <th className="text-left py-2 px-3 font-medium">État</th>
                    <th className="text-right py-2 px-3 font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {sensors.length === 0 && (
                    <tr><td colSpan={8} className="py-8 text-center text-slate-400">Aucun capteur</td></tr>
                  )}
                  {sensors.map(s => {
                    const isEditing = editingSensorId === s.id;
                    const unit = TYPE_UNITS[s.sensor_type] ?? "";
                    return (
                      <tr key={s.id} className="border-b border-slate-100 hover:bg-slate-50">
                        <td className="py-2 px-3 font-medium text-slate-800">{s.name}</td>
                        <td className="py-2 px-3">
                          <Badge variant="outline" className="text-[10px]">
                            {TYPE_LABELS[s.sensor_type] ?? s.sensor_type}
                          </Badge>
                        </td>
                        <td className="py-2 px-3 text-slate-600">{machineName(s.machine_id)}</td>
                        <td className="py-2 px-3">
                          {isEditing ? (
                            <input
                              type="number" step="0.1"
                              value={draftSensor?.sampling_rate_hz ?? 0}
                              onChange={e => setDraftSensor(d => ({ ...d!, sampling_rate_hz: parseFloat(e.target.value) }))}
                              className="w-20 px-2 py-1 border border-indigo-300 rounded text-xs"
                            />
                          ) : `${s.sampling_rate_hz.toFixed(1)}`}
                        </td>
                        <td className="py-2 px-3">
                          {isEditing ? (
                            <input
                              type="number" step="0.01"
                              value={draftSensor?.warning_threshold ?? 0}
                              onChange={e => setDraftSensor(d => ({ ...d!, warning_threshold: parseFloat(e.target.value) }))}
                              className="w-24 px-2 py-1 border border-amber-300 rounded text-xs"
                            />
                          ) : <span className="text-amber-700">{s.warning_threshold} {unit}</span>}
                        </td>
                        <td className="py-2 px-3">
                          {isEditing ? (
                            <input
                              type="number" step="0.01"
                              value={draftSensor?.critical_threshold ?? 0}
                              onChange={e => setDraftSensor(d => ({ ...d!, critical_threshold: parseFloat(e.target.value) }))}
                              className="w-24 px-2 py-1 border border-rose-300 rounded text-xs"
                            />
                          ) : <span className="text-rose-700">{s.critical_threshold} {unit}</span>}
                        </td>
                        <td className="py-2 px-3">
                          <button
                            onClick={() => toggleSensor(s)}
                            className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${
                              s.enabled ? "bg-emerald-100 text-emerald-700" : "bg-slate-200 text-slate-500"
                            }`}
                          >
                            {s.enabled ? "Activé" : "Désactivé"}
                          </button>
                        </td>
                        <td className="py-2 px-3 text-right">
                          {isEditing ? (
                            <div className="flex justify-end gap-1">
                              <Button size="sm" variant="default" className="h-6 text-[10px] gap-1" onClick={saveSensor}>
                                <Save className="w-3 h-3" /> Sauver
                              </Button>
                              <Button size="sm" variant="outline" className="h-6 text-[10px]" onClick={cancelEdit}>
                                Annuler
                              </Button>
                            </div>
                          ) : (
                            <div className="flex justify-end gap-1">
                              <Button size="sm" variant="ghost" className="h-6 text-[10px]" onClick={() => startEdit(s)}>
                                <Pencil className="w-3 h-3" />
                              </Button>
                              <Button size="sm" variant="ghost" className="h-6 text-[10px] text-rose-600" onClick={() => deleteSensor(s.id)}>
                                <Trash2 className="w-3 h-3" />
                              </Button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>

        {showAddSensor && (
          <AddSensorModal
            machines={machines}
            onClose={() => setShowAddSensor(false)}
            onSubmit={addSensor}
          />
        )}
        {showAddMachine && (
          <AddMachineModal
            onClose={() => setShowAddMachine(false)}
            onSubmit={addMachine}
          />
        )}
      </div>
    </AppShell>
  );
}

function AddSensorModal({ machines, onClose, onSubmit }: {
  machines: Machine[]; onClose: () => void; onSubmit: (f: any) => void;
}) {
  const [form, setForm] = useState({
    name: "",
    sensor_type: "vibration",
    machine_id: machines[0]?.id?.toString() ?? "",
    enabled: true,
    sampling_rate_hz: 2,
    warning_threshold: 0,
    critical_threshold: 0,
  });

  return (
    <div className="fixed inset-0 bg-slate-900/40 z-50 flex items-center justify-center p-4">
      <Card className="bg-white w-full max-w-md shadow-lg">
        <CardHeader>
          <CardTitle className="text-base">Nouveau capteur</CardTitle>
          <CardDescription className="text-xs">Renseigner le type, la machine et les seuils.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Field label="Nom">
            <input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })}
              className="w-full px-2 py-1.5 border border-slate-200 rounded text-sm" />
          </Field>
          <Field label="Type">
            <select value={form.sensor_type} onChange={e => setForm({ ...form, sensor_type: e.target.value })}
              className="w-full px-2 py-1.5 border border-slate-200 rounded text-sm">
              <option value="temperature">Température</option>
              <option value="pressure">Pression</option>
              <option value="vibration">Vibration</option>
            </select>
          </Field>
          <Field label="Machine">
            <select value={form.machine_id} onChange={e => setForm({ ...form, machine_id: e.target.value })}
              className="w-full px-2 py-1.5 border border-slate-200 rounded text-sm">
              <option value="">— Aucune —</option>
              {machines.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </Field>
          <div className="grid grid-cols-3 gap-2">
            <Field label="Fréq. (Hz)">
              <input type="number" step="0.1" value={form.sampling_rate_hz}
                onChange={e => setForm({ ...form, sampling_rate_hz: parseFloat(e.target.value) })}
                className="w-full px-2 py-1.5 border border-slate-200 rounded text-sm" />
            </Field>
            <Field label="Avertissement">
              <input type="number" step="0.01" value={form.warning_threshold}
                onChange={e => setForm({ ...form, warning_threshold: parseFloat(e.target.value) })}
                className="w-full px-2 py-1.5 border border-amber-200 rounded text-sm" />
            </Field>
            <Field label="Critique">
              <input type="number" step="0.01" value={form.critical_threshold}
                onChange={e => setForm({ ...form, critical_threshold: parseFloat(e.target.value) })}
                className="w-full px-2 py-1.5 border border-rose-200 rounded text-sm" />
            </Field>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={onClose}>Annuler</Button>
            <Button size="sm" onClick={() => onSubmit(form)} disabled={!form.name}>Créer</Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function AddMachineModal({ onClose, onSubmit }: {
  onClose: () => void; onSubmit: (f: any) => void;
}) {
  const [form, setForm] = useState({ name: "", location: "", rpm: 1500 });
  return (
    <div className="fixed inset-0 bg-slate-900/40 z-50 flex items-center justify-center p-4">
      <Card className="bg-white w-full max-w-md shadow-lg">
        <CardHeader>
          <CardTitle className="text-base">Nouvelle machine</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <Field label="Nom">
            <input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })}
              className="w-full px-2 py-1.5 border border-slate-200 rounded text-sm" />
          </Field>
          <Field label="Emplacement">
            <input value={form.location} onChange={e => setForm({ ...form, location: e.target.value })}
              className="w-full px-2 py-1.5 border border-slate-200 rounded text-sm" />
          </Field>
          <Field label="Vitesse de rotation (RPM)">
            <input type="number" value={form.rpm}
              onChange={e => setForm({ ...form, rpm: parseFloat(e.target.value) })}
              className="w-full px-2 py-1.5 border border-slate-200 rounded text-sm" />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={onClose}>Annuler</Button>
            <Button size="sm" onClick={() => onSubmit(form)} disabled={!form.name}>Créer</Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-[10px] font-medium text-slate-500 uppercase tracking-wider mb-1">{label}</label>
      {children}
    </div>
  );
}
