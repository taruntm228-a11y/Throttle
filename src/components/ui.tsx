'use client';
import type { Severity, Status } from '@/lib/types';

export const STATUS_COLOR: Record<Status, string> = {
  green: '#95D600',
  amber: '#FFB547',
  red: '#FF4D3D',
  nodata: '#8A8D84',
};
export const SEV_COLOR: Record<Severity, string> = { red: '#FF4D3D', amber: '#FFB547', info: '#8A8D84' };
export const STATUS_LABEL: Record<Status, string> = { green: 'On pace', amber: 'Watch', red: 'Act now', nodata: 'No data' };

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
    <section className={`bg-pit-panel border border-pit-line rounded ${className}`}>
      {title && (
        <header className="flex items-baseline justify-between gap-4 px-5 pt-4 pb-3 border-b border-pit-line">
          <h2 className="font-display text-[22px] font-semibold leading-none tracking-wide">{title}</h2>
          {note && <div className="text-[13px] text-pit-mute">{note}</div>}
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
        active ? 'bg-volt text-black border-volt font-semibold' : 'border-pit-line text-pit-text hover:border-pit-mute'
      }`}
    >
      {children}
    </button>
  );
}
