'use client';
import type { Severity, Status } from '@/lib/types';

export const STATUS_COLOR: Record<Status, string> = { green: '#5E9A00', amber: '#D98E00', red: '#E5402A', nodata: '#9A9E94' };
export const SEV_COLOR: Record<Severity, string> = { red: '#E5402A', amber: '#D98E00', info: '#9A9E94' };
export const STATUS_LABEL: Record<Status, string> = { green: 'On pace', amber: 'Watch', red: 'Act now', nodata: 'No data' };
export const TOOLTIP = {
  contentStyle: { background: '#0A0A0A', border: 'none', borderRadius: 8, color: '#fff', fontSize: 13 },
  labelStyle: { color: '#fff' },
  itemStyle: { color: '#fff' },
};

export function Dot({ color, size = 8 }: { color: string; size?: number }) {
  return <span aria-hidden className="inline-block rounded-full shrink-0" style={{ width: size, height: size, background: color }} />;
}

export function StatusPill({ status }: { status: Status }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[13px] text-pit-text">
      <Dot color={STATUS_COLOR[status]} />
      {STATUS_LABEL[status]}
    </span>
  );
}

export function Panel({ title, note, children, className = '' }: { title?: string; note?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={`bg-pit-panel border border-pit-line rounded-xl shadow-card ${className}`}>
      {title && (
        <header className="flex items-baseline justify-between gap-4 px-5 pt-4 pb-3">
          <h2 className="text-[16px] font-semibold">{title}</h2>
          {note && <div className="text-[13px] text-pit-mute text-right">{note}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

export function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`px-3 py-1 rounded-full text-[13px] border transition-colors ${
        active ? 'bg-pit-text text-white border-pit-text font-medium' : 'bg-white border-pit-line text-pit-text hover:border-pit-mute'
      }`}
    >
      {children}
    </button>
  );
}
