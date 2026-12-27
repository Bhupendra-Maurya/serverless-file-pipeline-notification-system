import { useMemo, useState } from 'react';
import { Download, Search, Trash2, X } from 'lucide-react';
import { DynamoDbItem, PipelineConfig } from '../types/pipeline';
import { formatBytes, formatUtcTimestamp, getTableArn } from '../lib/pipeline';
import { CopyButton } from './ui/CopyButton';
import { OutcomeLabel } from './ui/OutcomeLabel';

interface DynamoDbViewProps {
  config: PipelineConfig;
  items: DynamoDbItem[];
  onDeleteItem: (id: string) => void;
  onGoToWorkbench: () => void;
}

export function DynamoDbView({
  config,
  items,
  onDeleteItem,
  onGoToWorkbench,
}: DynamoDbViewProps) {
  const [query, setQuery] = useState('');
  const [extFilter, setExtFilter] = useState('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const extensions = useMemo(() => {
    const set = new Set<string>();
    items.forEach((item) => {
      if (item.extension) set.add(item.extension);
    });
    return Array.from(set).sort();
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (extFilter !== 'all' && item.extension !== extFilter) return false;
      if (!q) return true;
      return (
        item.fileKey.toLowerCase().includes(q) ||
        item.contentType.toLowerCase().includes(q) ||
        item.bucketName.toLowerCase().includes(q) ||
        item.requestId.toLowerCase().includes(q)
      );
    });
  }, [items, query, extFilter]);

  const selectedItem = items.find((i) => i.id === selectedId) ?? null;

  const totalBytes = useMemo(
    () => items.reduce((acc, i) => acc + i.sizeBytes, 0),
    [items]
  );

  const handleExportCsv = () => {
    const header = [
      'fileKey',
      'bucketName',
      'contentType',
      'sizeBytes',
      'uploadedAt',
      'status',
      'requestId',
    ];
    const escape = (v: string | number) => {
      const s = String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const rows = filteredItems.map((i) =>
      [
        i.fileKey,
        i.bucketName,
        i.contentType,
        i.sizeBytes,
        i.uploadedAt,
        i.status,
        i.requestId,
      ]
        .map(escape)
        .join(',')
    );
    const csv = [header.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${config.tableName}-export.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Header metadata bar */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Table: <span className="font-mono">{config.tableName}</span>
          </h2>
          <p className="text-xs text-slate-500 mt-1 font-mono break-all">
            {getTableArn(config)} · Partition key: fileKey (String) · Capacity: On-demand
          </p>
        </div>

        <div className="flex items-center gap-4 text-xs text-slate-600 tabular-nums">
          <span>
            <strong className="text-slate-900 font-semibold">{items.length}</strong> item
            {items.length === 1 ? '' : 's'}
          </span>
          <span aria-hidden="true" className="text-slate-300">
            ·
          </span>
          <span>
            <strong className="text-slate-900 font-semibold">{formatBytes(totalBytes)}</strong>{' '}
            indexed
          </span>
          {items.length > 0 && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Download CSV
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by fileKey, contentType, or request ID..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-md text-slate-900 focus:border-orange-600 focus:outline-none"
          />
        </div>

        {extensions.length > 0 && (
          <div className="flex items-center gap-1 p-0.5 bg-slate-200/60 rounded-md overflow-x-auto">
            <button
              type="button"
              onClick={() => setExtFilter('all')}
              className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                extFilter === 'all'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All
            </button>
            {extensions.map((ext) => (
              <button
                key={ext}
                type="button"
                onClick={() => setExtFilter(ext)}
                className={`px-2.5 py-1 text-xs font-mono font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  extFilter === ext
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {ext}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Main content: table + optional detail panel */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div
          className={`${
            selectedItem ? 'xl:col-span-7' : 'xl:col-span-12'
          } bg-white border border-slate-200 rounded-lg overflow-hidden`}
        >
          {filteredItems.length === 0 ? (
            <div className="py-16 px-6 text-center">
              <p className="text-sm font-medium text-slate-900">
                {items.length === 0
                  ? `No records in ${config.tableName} yet`
                  : 'No items match your current filter'}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {items.length === 0
                  ? 'Upload a valid PDF, CSV, or image to write its metadata item here.'
                  : 'Clear the search input or extension filter to see all stored records.'}
              </p>
              {items.length === 0 && (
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
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-600">
                    <th className="py-2.5 px-4 whitespace-nowrap">fileKey</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">contentType</th>
                    <th className="py-2.5 px-3 whitespace-nowrap text-right">sizeBytes</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">uploadedAt</th>
                    <th className="py-2.5 px-4 whitespace-nowrap">status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredItems.map((item) => {
                    const isSelected = item.id === selectedId;
                    return (
                      <tr
                        key={item.id}
                        onClick={() => setSelectedId(isSelected ? null : item.id)}
                        className={`transition-colors cursor-pointer ${
                          isSelected ? 'bg-orange-50/50' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="py-2.5 px-4 font-mono text-slate-900 font-medium max-w-[260px] truncate">
                          {item.fileKey}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-600 whitespace-nowrap">
                          {item.contentType}
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700 text-right whitespace-nowrap">
                          {item.sizeBytes.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                          {formatUtcTimestamp(item.uploadedAt)}
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          <OutcomeLabel outcome={item.status} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Item Detail Inspector */}
        {selectedItem && (
          <aside className="xl:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-slate-900 font-mono truncate">
                  {selectedItem.fileKey}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 font-mono">
                  {selectedItem.bucketName} · {formatBytes(selectedItem.sizeBytes)}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close detail panel"
                onClick={() => setSelectedId(null)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {selectedItem.rawS3Key !== selectedItem.fileKey && (
              <div className="text-xs bg-slate-50 border border-slate-200 rounded-md p-3">
                <span className="font-semibold text-slate-900 block mb-1">
                  Encoded S3 key decoded via unquote_plus
                </span>
                <p className="font-mono text-slate-600 break-all">Raw: {selectedItem.rawS3Key}</p>
                <p className="font-mono text-slate-900 break-all mt-0.5">
                  Saved: {selectedItem.fileKey}
                </p>
              </div>
            )}

            {selectedItem.previewDataUrl && (
              <div>
                <p className="text-xs font-medium text-slate-700 mb-1.5">Local file preview</p>
                <img
                  src={selectedItem.previewDataUrl}
                  alt={selectedItem.fileKey}
                  referrerPolicy="no-referrer"
                  className="w-full max-h-52 object-contain bg-slate-50 border border-slate-200 rounded-md"
                />
              </div>
            )}

            {selectedItem.previewText && (
              <div>
                <p className="text-xs font-medium text-slate-700 mb-1.5">
                  CSV / text excerpt (first 1,200 chars)
                </p>
                <pre className="bg-slate-50 border border-slate-200 text-slate-800 text-[11px] font-mono rounded-md p-3 overflow-x-auto max-h-40">
                  {selectedItem.previewText}
                </pre>
              </div>
            )}

            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="text-xs font-medium text-slate-700">DynamoDB item JSON</span>
                <CopyButton
                  text={JSON.stringify(
                    {
                      fileKey: selectedItem.fileKey,
                      bucketName: selectedItem.bucketName,
                      contentType: selectedItem.contentType,
                      sizeBytes: selectedItem.sizeBytes,
                      uploadedAt: selectedItem.uploadedAt,
                      status: selectedItem.status,
                      requestId: selectedItem.requestId,
                      eTag: selectedItem.eTag,
                    },
                    null,
                    2
                  )}
                  label="Copy JSON"
                />
              </div>
              <pre className="bg-slate-900 text-slate-100 text-xs font-mono rounded-md p-3.5 overflow-x-auto">
                {JSON.stringify(
                  {
                    fileKey: selectedItem.fileKey,
                    bucketName: selectedItem.bucketName,
                    contentType: selectedItem.contentType,
                    sizeBytes: selectedItem.sizeBytes,
                    uploadedAt: selectedItem.uploadedAt,
                    status: selectedItem.status,
                    requestId: selectedItem.requestId,
                    eTag: selectedItem.eTag,
                  },
                  null,
                  2
                )}
              </pre>
            </div>

            <div className="pt-2 border-t border-slate-100 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  onDeleteItem(selectedItem.id);
                  setSelectedId(null);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 border border-red-200 rounded-md transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                Delete item
              </button>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
