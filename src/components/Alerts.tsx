'use client';
import { useState } from 'react';
import { usd } from '@/lib/format';
import type { Alert, Severity } from '@/lib/types';
import { Chip, SEV_COLOR } from './ui';

const TYPE_LABEL: Record<Alert['type'], string> = {
  underspend: 'Underspend',
  overspend: 'Overspend',
  stall: 'Delivery stalled',
  fatigue: 'Creative fatigue',
  cpm: 'CPM',
  missing: 'Missing data',
};

export function AlertCard({ a }: { a: Alert }) {
  const [open, setOpen] = useState(a.severity !== 'info');
  return (
    <li className="border-l-[3px] bg-pit-raised rounded-r" style={{ borderColor: SEV_COLOR[a.severity] }}>
      <button onClick={() => setOpen(!open)} aria-expanded={open} className="w-full text-left px-4 pt-3 pb-2">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-[13px]" style={{ color: SEV_COLOR[a.severity] }}>{TYPE_LABEL[a.type]}</span>
          <span className="num text-[16px] text-pit-text whitespace-nowrap">
            {usd(a.impactUSD)} <span className="font-sans text-[12px] text-pit-mute">at stake</span>
          </span>
        </div>
        <div className="font-medium leading-snug mt-0.5">{a.title}</div>
      </button>
      {open && (
        <div className="px-4 pb-3 text-[14px] space-y-2">
          <p className="text-pit-mute">{a.why}</p>
          <p><span className="text-volt-ink font-semibold">Do this: </span>{a.action}</p>
        </div>
      )}
    </li>
  );
}

export function Alerts({ alerts }: { alerts: Alert[] }) {
  const [filter, setFilter] = useState<Severity | 'all'>('all');
  const red = alerts.filter((a) => a.severity === 'red').length;
  const amber = alerts.filter((a) => a.severity === 'amber').length;
  const info = alerts.filter((a) => a.severity === 'info').length;
  const shown = filter === 'all' ? alerts : alerts.filter((a) => a.severity === filter);
  return (
    <div className="p-4">
      <div className="flex flex-wrap gap-2 mb-3">
        <Chip active={filter === 'all'} onClick={() => setFilter('all')}>All {alerts.length}</Chip>
        <Chip active={filter === 'red'} onClick={() => setFilter('red')}>Act now {red}</Chip>
        <Chip active={filter === 'amber'} onClick={() => setFilter('amber')}>Watch {amber}</Chip>
        <Chip active={filter === 'info'} onClick={() => setFilter('info')}>Explained {info}</Chip>
      </div>
      {shown.length === 0 ? (
        <p className="text-pit-mute text-[14px] py-6">Nothing here. Every line is inside its rules.</p>
      ) : (
        <ul className="space-y-2.5">{shown.map((a) => <AlertCard key={a.id} a={a} />)}</ul>
      )}
    </div>
  );
}
