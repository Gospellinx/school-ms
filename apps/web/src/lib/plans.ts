'use client';

import { useApi } from './api';

export type PlanModule = 'core' | 'fees' | 'cbt' | 'messaging' | 'operations' | 'ai' | 'autopilot' | 'learning';

export interface EffectivePlan {
  key: string;
  modules: PlanModule[];
  studentLimit: number | null;
  status: 'trial' | 'active' | 'grace' | 'lapsed' | 'free';
  trialEndsAt: string | null;
  paidUntil: string | null;
}

export interface Plan {
  key: string;
  name: string;
  priceKobo: number;
  studentLimit: number | null;
  features: string[];
  modules?: PlanModule[];
  highlighted: boolean;
}

/** The school's plan today, for showing what is locked. */
export function usePlan() {
  return useApi<EffectivePlan>('billing/plan');
}

export function planLabel(p: EffectivePlan): string {
  const name = p.key === 'trial' ? 'Free trial' : p.key.charAt(0).toUpperCase() + p.key.slice(1);
  return { trial: name, active: name, grace: `${name} (payment due)`, lapsed: 'Free (trial or plan ended)', free: 'Free' }[p.status];
}
