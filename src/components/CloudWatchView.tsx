import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Download, Search } from 'lucide-react';
import { CloudWatchLogEntry, PipelineConfig, PipelineOutcome } from '../types/pipeline';
import { formatUtcTimestamp, getLogGroupName } from '../lib/pipeline';
import { CopyButton } from './ui/CopyButton';
import { OutcomeLabel } from './ui/OutcomeLabel';

interface CloudWatchViewProps {
  config: PipelineConfig;
  logs: CloudWatchLogEntry[];
  onGoToWorkbench: () => void;
}

type LogFilter = 'ALL' | Exclude<PipelineOutcome, 'NOT_INVOKED'>;

export function CloudWatchView({
  config,
  logs,
  onGoToWorkbench,
}: CloudWatchViewProps) {
  const [filter, setFilter] = useState<LogFilter>('ALL');
  const [query, setQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(logs[0]?.id ?? null);

  const counts = useMemo(() => {
    const c = { PROCESSED: 0, REJECTED: 0, ERROR: 0 };
    logs.forEach((l) => {
      if (l.event === 'PROCESSED') c.PROCESSED += 1;
      if (l.event === 'REJECTED') c.REJECTED += 1;
      if (l.event === 'ERROR') c.ERROR += 1;
    });
    return c;
  }, [logs]);

  const filteredLogs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return logs.filter((log) => {
      if (filter !== 'ALL' && log.event !== filter) return false;
      if (!q) return true;
      return (
        log.message.toLowerCase().includes(q) ||
        log.requestId.toLowerCase().includes(q) ||
        JSON.stringify(log.payload).toLowerCase().includes(q)
      );
    });
  }, [logs, filter, query]);

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(filteredLogs, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cloudwatch-${config.lambdaFunctionName}-logs.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filterTabs: { id: LogFilter; label: string; count: number }[] = [
    { id: 'ALL', label: 'All events', count: logs.length },
    { id: 'PROCESSED', label: 'Processed', count: counts.PROCESSED },
    { id: 'REJECTED', label: 'Rejected', count: counts.REJECTED },
    { id: 'ERROR', label: 'Errors', count: counts.ERROR },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 font-mono">
            {getLogGroupName(config)}
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Structured JSON execution logs, skipped extensions, and IAM exception traces.
          </p>
        </div>

        {logs.length > 0 && (
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Export JSON
          </button>
        )}
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-0.5 bg-slate-200/60 rounded-md overflow-x-auto">
          {filterTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                filter === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label} ({tab.count})
            </button>
          ))}
        </div>

        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter logs (e.g. AccessDenied, REJECTED, .pdf)..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-md text-slate-900 focus:border-orange-600 focus:outline-none"
          />
        </div>
      </div>

      {/* Log Stream */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        {filteredLogs.length === 0 ? (
          <div className="py-16 px-6 text-center">
            <p className="text-sm font-medium text-slate-900">
              {logs.length === 0
                ? 'No CloudWatch log events recorded'
                : 'No log events match your filter'}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {logs.length === 0
                ? 'Trigger a file upload or IAM failure scenario to inspect structured JSON logs.'
                : 'Note: Files uploaded outside the uploads/ prefix do not invoke Lambda or write logs.'}
            </p>
            {logs.length === 0 && (
              <button
                type="button"
                onClick={onGoToWorkbench}
                className="mt-4 px-4 py-2 text-xs font-semibold text-white bg-orange-700 hover:bg-orange-800 rounded-md transition-colors cursor-pointer"
              >
                Go to Test Workbench
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredLogs.map((log) => {
              const isOpen = expandedId === log.id;
              return (
                <div key={log.id} className="transition-colors">
                  <button
                    type="button"
                    onClick={() => setExpandedId(isOpen ? null : log.id)}
                    className="w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors cursor-pointer flex items-start gap-3"
                  >
                    <span className="mt-0.5 text-slate-400 shrink-0">
                      {isOpen ? (
                        <ChevronDown className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <ChevronRight className="w-4 h-4" aria-hidden="true" />
                      )}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 flex-wrap">
                          <OutcomeLabel outcome={log.event} />
                          <span className="text-xs font-mono tabular-nums text-slate-500">
                            {formatUtcTimestamp(log.timestamp)}
                          </span>
                          {log.metrics && (
                            <span className="text-[11px] font-mono tabular-nums text-slate-400">
                              {log.metrics.durationMs} ms · {log.metrics.maxMemoryUsedMb}/
                              {log.metrics.memorySizeMb} MB
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] font-mono text-slate-400 truncate max-w-[210px]">
                          {log.requestId}
                        </span>
                      </div>
                      <p className="text-xs font-mono text-slate-800 mt-1 break-words">
                        {log.message}
                      </p>
                    </div>
                  </button>

                  {isOpen && (
                    <div className="px-4 pb-4 pl-11 space-y-2.5 bg-slate-50/60 border-t border-slate-100">
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-3">
                        <span className="text-[11px] font-mono text-slate-500 break-all">
                          Log stream: {log.logStream}
                        </span>
                        <CopyButton
                          text={JSON.stringify(log.payload, null, 2)}
                          label="Copy JSON"
                        />
                      </div>
                      <pre className="bg-slate-900 text-slate-100 text-xs font-mono rounded-md p-3.5 overflow-x-auto">
                        {JSON.stringify(log.payload, null, 2)}
                      </pre>
                      {log.metrics && (
                        <p className="text-[11px] font-mono text-slate-600 tabular-nums break-all">
                          REPORT RequestId: {log.requestId} Duration:{' '}
                          {log.metrics.durationMs.toFixed(2)} ms Billed Duration:{' '}
                          {log.metrics.billedDurationMs} ms Memory Size:{' '}
                          {log.metrics.memorySizeMb} MB Max Memory Used:{' '}
                          {log.metrics.maxMemoryUsedMb} MB
                        </p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
