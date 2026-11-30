export interface Fase { kind: 'ambient'|'fridge'; temperatureC: number; durationHours: number }
export interface Esito {
 status: 'invalid'|'outside-support'|'experimental-estimate'|'documented-protocol';
 suggestedHydrationPct: number|null;
 hydrationRangePct: [number,number]|null;
 rangeMeaning: string;
 warnings: string[];
 diagnostics?: { M1aAnchored: number; exposureRatio: number };
 modelVersion: string;
}
export function estimate(req: {phases:Fase[]; freshYeastPct?:number}): Esito;
export function calibrate(): {ma:{Q:number;b:number}};
export const VERSION: string;
