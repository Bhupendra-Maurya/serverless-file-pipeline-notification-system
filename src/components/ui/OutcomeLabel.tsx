import { AlertTriangle, CheckCircle2, MinusCircle, XCircle } from 'lucide-react';
import { PipelineOutcome } from '../../types/pipeline';

interface OutcomeLabelProps {
  outcome: PipelineOutcome;
  className?: string;
}

const OUTCOME_META: Record<
  PipelineOutcome,
  { text: string; colorClass: string; Icon: typeof CheckCircle2 }
> = {
  PROCESSED: {
    text: 'Processed',
    colorClass: 'text-emerald-700',
    Icon: CheckCircle2,
  },
  REJECTED: {
    text: 'Rejected',
    colorClass: 'text-amber-700',
    Icon: AlertTriangle,
  },
  ERROR: {
    text: 'Error',
    colorClass: 'text-red-700',
    Icon: XCircle,
  },
  NOT_INVOKED: {
    text: 'Not invoked',
    colorClass: 'text-slate-500',
    Icon: MinusCircle,
  },
};

export function OutcomeLabel({ outcome, className = '' }: OutcomeLabelProps) {
  const { text, colorClass, Icon } = OUTCOME_META[outcome];
  return (
    <span
      className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${colorClass} ${className}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{text}</span>
    </span>
  );
}
