/** Durate visualizzate al minuto, mai come frazioni decimali di ora. */
export function minutiDaOre(testo: string): number|null {
 const s=testo.trim().replace(',','.');if(!/^-?\d+(?:\.\d+)?$/.test(s))return null;
 const n=Number(s);return Number.isFinite(n)?Math.round(n*60):null;
}
export function durataHHMM(minuti: number|null): string {
 if(minuti===null||!Number.isFinite(minuti))return '';
 const n=Math.round(Math.abs(minuti));return `${minuti<0?'-':''}${String(Math.floor(n/60)).padStart(2,'0')}:${String(n%60).padStart(2,'0')}`;
}
export function minutiDaHHMM(testo:string):number|null {
 const m=/^(-?)(\d{1,3}):([0-5]\d)$/.exec(testo.trim());
 return m?(m[1]? -1:1)*(Number(m[2])*60+Number(m[3])):null;
}
export function testoDurata(ore:number):string {
 if(!Number.isFinite(ore))return '—';const n=Math.round(Math.abs(ore)*60),h=Math.floor(n/60),m=n%60;
 return `${ore<0?'-':''}${h?`${h} h`:''}${h&&m?' ':''}${m?`${m} min`:''}${!h&&!m?'0 min':''}`;
}
