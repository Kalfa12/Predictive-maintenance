import { create } from 'zustand'

export interface TelemetryData {
  timestamp: string;
  temperature: number;
  vibration: number;
  pressure: number;
}

export interface RulPoint {
  timestamp: string;
  rul: number;
  anomaly: string;
}

export interface SensorStats {
  rms: number;
  kurtosis: number;
  peak_to_peak: number;
  crest_factor: number;
}

export interface Statistics {
  vibration: SensorStats;
  temperature: SensorStats;
  pressure: SensorStats;
}

export interface FaultDiagnosis {
  fault_type: string;
  confidence: number;
  dominant_freq_hz: number;
  label_fr: string;
  description: string;
}

interface AppState {
  isConnected: boolean;
  telemetry: TelemetryData | null;
  telemetryHistory: TelemetryData[];
  rul: number | null;
  rulHistory: RulPoint[];
  faultMode: boolean;
  statistics: Statistics | null;
  activeModel: string | null;
  fault: FaultDiagnosis | null;
  setIsConnected: (status: boolean) => void;
  setTelemetry: (data: TelemetryData) => void;
  setRul: (rul: number) => void;
  setRulHistory: (history: RulPoint[]) => void;
  setFaultMode: (mode: boolean) => void;
  setStatistics: (stats: Statistics) => void;
  setActiveModel: (model: string) => void;
  setFault: (fault: FaultDiagnosis | null) => void;
}

export const useStore = create<AppState>((set) => ({
  isConnected: false,
  telemetry: null,
  telemetryHistory: [],
  rul: null,
  rulHistory: [],
  faultMode: false,
  statistics: null,
  activeModel: null,
  fault: null,
  setIsConnected: (status) => set({ isConnected: status }),
  setTelemetry: (data) => set((state) => {
    const newHistory = [...state.telemetryHistory, data];
    if (newHistory.length > 60) newHistory.shift();
    return { telemetry: data, telemetryHistory: newHistory };
  }),
  setRul: (rul) => set({ rul }),
  setRulHistory: (history) => set({ rulHistory: history }),
  setFaultMode: (mode) => set({ faultMode: mode }),
  setStatistics: (stats) => set({ statistics: stats }),
  setActiveModel: (model) => set({ activeModel: model }),
  setFault: (fault) => set({ fault }),
}))
