export type Status = 'Attention' | 'Stable' | 'New activity' | 'Insufficient data';
export type Flag = 'duplicate' | 'missing' | 'bad_date' | 'negative' | 'outlier' | 'unknown_service' | 'bad_type';
export interface UsageRow { service: string; date: string; usage: number; error: number | null; flags: Flag[] }
export interface Service {
  rank: number; name: string; status: Status; reason: string;
  recentMean: number; priorMean: number; changePercent: number | null;
  volume: number; presentDays: { recent: number; prior: number }; qualityFlags: Flag[];
}
export interface Insight { service: string; text: string; changePercent: number | null }
export interface Summary {
  attentionCount: number; worstService: string | null; worstChangePercent: number | null;
  worstLabel: 'Worst 7-day change' | 'No clear worsening' | 'New activity';
  cleanRowsPercent: number; dataQualityIssues: number; affectedRows: number; totalRows: number;
  insight: Insight | null; generatedAt: string;
}
export interface UsageResponse { rows: UsageRow[]; total: number; limit: number; offset: number; truncated: boolean }
export interface Dataset {
  meta: { rawRows: number; derivedRows: number; affectedRows: number; services: string[]; rowsSha256: string; usageUnit: string };
  rows: UsageRow[];
}
export interface QualityEvent { rawIndex: number; service: string; date: string; flag: Flag }
