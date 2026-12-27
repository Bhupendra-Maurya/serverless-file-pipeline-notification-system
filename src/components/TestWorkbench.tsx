import { useRef, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronRight,
  Play,
  Terminal,
  Upload,
} from 'lucide-react';
import {
  ExecutionRun,
  ExecutionStepTrace,
  NavSection,
  PipelineConfig,
  TestScenario,
} from '../types/pipeline';
import {
  TEST_SCENARIOS,
  formatBytes,
  formatUtcTimestamp,
  inferContentType,
} from '../lib/pipeline';
import { ArchitectureDiagram } from './ArchitectureDiagram';
import { CopyButton } from './ui/CopyButton';
import { OutcomeLabel } from './ui/OutcomeLabel';

interface TestWorkbenchProps {
  config: PipelineConfig;
  runs: ExecutionRun[];
  selectedRunId: string | null;
  activeStageIndex: number;
  isRunning: boolean;
  onSelectRun: (runId: string) => void;
  onRunCustomUpload: (payload: {
    fileName: string;
    prefix: string;
    sizeBytes: number;
    contentType?: string;
    preserveEncodedKey?: boolean;
    previewDataUrl?: string;
    previewText?: string;
  }) => void;
  onRunScenario: (scenario: TestScenario) => void;
  onNavigate: (section: NavSection) => void;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
}

const PRESET_SAMPLES = [
  { label: 'invoice.pdf', sizeBytes: 245810, type: 'application/pdf' },
  { label: 'sales-data.csv', sizeBytes: 48200, type: 'text/csv' },
  { label: 'receipt.png', sizeBytes: 612400, type: 'image/png' },
  { label: 'script.exe', sizeBytes: 84120, type: 'application/octet-stream' },
  { label: 'my+report%201.pdf', sizeBytes: 512304, type: 'application/pdf', encoded: true },
];

export function TestWorkbench({
  config,
  runs,
  selectedRunId,
  activeStageIndex,
  isRunning,
  onSelectRun,
  onRunCustomUpload,
  onRunScenario,
  onNavigate,
  fileInputRef,
}: TestWorkbenchProps) {
  const [prefix, setPrefix] = useState(config.s3PrefixFilter || 'uploads/');
  const [customFileName, setCustomFileName] = useState('monthly-statement.pdf');
  const [customSizeKb, setCustomSizeKb] = useState('142');
  const [preserveEncoded, setPreserveEncoded] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [showEventJson, setShowEventJson] = useState(false);
  const [inputMode, setInputMode] = useState<'upload' | 'manual'>('upload');

  const dropCounter = useRef(0);

  const activeRun =
    runs.find((r) => r.id === selectedRunId) ?? (runs.length > 0 ? runs[0] : null);

  const activeSteps: ExecutionStepTrace[] = activeRun?.steps ?? [];

  const handleLocalFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const file = fileList[0];
    const contentType = inferContentType(file.name, file.type);

    const dispatch = (previewDataUrl?: string, previewText?: string) => {
      onRunCustomUpload({
        fileName: file.name,
        prefix,
        sizeBytes: file.size || 0,
        contentType,
        previewDataUrl,
        previewText,
      });
    };

    if (contentType.startsWith('image/') && file.size <= 2_500_000) {
      const reader = new FileReader();
      reader.onload = () => dispatch(typeof reader.result === 'string' ? reader.result : undefined);
      reader.onerror = () => dispatch();
      reader.readAsDataURL(file);
    } else if (
      (contentType === 'text/csv' || file.name.toLowerCase().endsWith('.csv') || contentType.startsWith('text/')) &&
      file.size <= 200_000
    ) {
      const reader = new FileReader();
      reader.onload = () => {
        const text = typeof reader.result === 'string' ? reader.result.slice(0, 1200) : undefined;
        dispatch(undefined, text);
      };
      reader.onerror = () => dispatch();
      reader.readAsText(file);
    } else {
      dispatch();
    }

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = customFileName.trim();
    if (!cleaned) return;
    const parsedKb = Number(customSizeKb);
    const sizeBytes = Number.isFinite(parsedKb) && parsedKb >= 0 ? Math.round(parsedKb * 1024) : 102400;
    onRunCustomUpload({
      fileName: cleaned,
      prefix,
      sizeBytes,
      preserveEncodedKey: preserveEncoded,
    });
  };

  return (
    <div className="space-y-6">
      {/* Live Architecture Trace Diagram */}
      <ArchitectureDiagram
        config={config}
        activeSteps={activeSteps}
        activeStageIndex={activeStageIndex}
        isRunning={isRunning}
        onNavigate={onNavigate}
      />

      {/* Main 2-column split: Upload/Trigger controls + Quick Test Scenarios */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Upload & Simulate */}
        <section className="xl:col-span-7 bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Upload to Amazon S3
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Files stay locally in your browser. Allowed:{' '}
                <span className="font-mono">{config.allowedExtensions.join(', ')}</span>
              </p>
            </div>

            <div className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-md">
              <button
                type="button"
                onClick={() => setInputMode('upload')}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  inputMode === 'upload'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Local file
              </button>
              <button
                type="button"
                onClick={() => setInputMode('manual')}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  inputMode === 'manual'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Custom key
              </button>
            </div>
          </div>

          {/* Prefix selector */}
          <div className="mb-4">
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Destination S3 prefix
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={prefix}
                onChange={(e) => setPrefix(e.target.value)}
                placeholder="uploads/"
                className="flex-1 min-w-[180px] px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-md text-slate-900 focus:border-orange-600 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setPrefix(config.s3PrefixFilter || 'uploads/')}
                className={`px-3 py-2 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  prefix === (config.s3PrefixFilter || 'uploads/')
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {config.s3PrefixFilter || 'uploads/'} (triggers)
              </button>
              <button
                type="button"
                onClick={() => setPrefix('')}
                className={`px-3 py-2 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  prefix === ''
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                Bucket root (isolated)
              </button>
            </div>
          </div>

          {inputMode === 'upload' ? (
            <div
              onDragEnter={(e) => {
                e.preventDefault();
                dropCounter.current += 1;
                setIsDragging(true);
              }}
              onDragOver={(e) => {
                e.preventDefault();
              }}
              onDragLeave={() => {
                dropCounter.current -= 1;
                if (dropCounter.current <= 0) {
                  dropCounter.current = 0;
                  setIsDragging(false);
                }
              }}
              onDrop={(e) => {
                e.preventDefault();
                dropCounter.current = 0;
                setIsDragging(false);
                handleLocalFiles(e.dataTransfer.files);
              }}
              className={`border border-dashed rounded-lg px-6 py-9 text-center transition-colors ${
                isDragging
                  ? 'border-orange-600 bg-orange-50/40'
                  : 'border-slate-300 bg-slate-50/60 hover:bg-slate-50'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                className="hidden"
                onChange={(e) => handleLocalFiles(e.target.files)}
              />
              <Upload
                className={`w-6 h-6 mx-auto mb-2.5 ${
                  isDragging ? 'text-orange-700' : 'text-slate-400'
                }`}
                aria-hidden="true"
              />
              <p className="text-sm font-medium text-slate-900">
                Drop any document here to run the pipeline
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Try a PDF, CSV, or PNG — or drop an unsupported file like .exe or .txt to test rejection.
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  disabled={isRunning}
                  onClick={() => fileInputRef.current?.click()}
                  className="px-4 py-2 text-xs font-semibold text-white bg-orange-700 hover:bg-orange-800 disabled:opacity-60 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Choose local file
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleManualSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Filename (supports URL-encoded strings)
                  </label>
                  <input
                    type="text"
                    value={customFileName}
                    onChange={(e) => setCustomFileName(e.target.value)}
                    placeholder="my+report%201.pdf"
                    className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-md text-slate-900 focus:border-orange-600 focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Size (KB)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={customSizeKb}
                    onChange={(e) => setCustomSizeKb(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-md text-slate-900 focus:border-orange-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={preserveEncoded}
                    onChange={(e) => setPreserveEncoded(e.target.checked)}
                    className="rounded border-slate-300 text-orange-700 focus:ring-orange-600"
                  />
                  Send filename already URL-encoded (tests <code className="font-mono">unquote_plus</code>)
                </label>

                <button
                  type="submit"
                  disabled={isRunning}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-orange-700 hover:bg-orange-800 disabled:opacity-60 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" aria-hidden="true" />
                  Run upload
                </button>
              </div>
            </form>
          )}

          {/* Quick sample filename buttons */}
          <div className="mt-4 pt-3.5 border-t border-slate-100 flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-500 mr-1">Quick samples:</span>
            {PRESET_SAMPLES.map((sample) => (
              <button
                key={sample.label}
                type="button"
                disabled={isRunning}
                onClick={() =>
                  onRunCustomUpload({
                    fileName: sample.label,
                    prefix,
                    sizeBytes: sample.sizeBytes,
                    contentType: sample.type,
                    preserveEncodedKey: sample.encoded,
                  })
                }
                className="px-2.5 py-1 text-xs font-mono text-slate-700 bg-slate-100 hover:bg-slate-200/80 disabled:opacity-60 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {sample.label}
              </button>
            ))}
          </div>
        </section>

        {/* Right: Quick Test Scenarios */}
        <section className="xl:col-span-5 bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-baseline justify-between gap-2 mb-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Verification scenarios
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                One-click runs matching the project test suite.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('matrix')}
              className="text-xs font-medium text-orange-700 hover:text-orange-800 inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Full matrix
              <ArrowRight className="w-3 h-3" aria-hidden="true" />
            </button>
          </div>

          <div className="divide-y divide-slate-100">
            {TEST_SCENARIOS.map((scenario) => (
              <div
                key={scenario.id}
                className="py-2.5 flex items-start justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-baseline gap-2 flex-wrap">
                    <span className="text-sm font-medium text-slate-900">
                      {scenario.title}
                    </span>
                    <span className="text-[11px] font-mono text-slate-500">
                      {scenario.prefix}
                      {scenario.fileName}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {scenario.expectedResult}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isRunning}
                  onClick={() => onRunScenario(scenario)}
                  className="px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 bg-white hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Run
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Bottom split: Latest Execution Detail + Recent Executions History */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Selected Execution Trace Detail */}
        <section className="xl:col-span-8 bg-white border border-slate-200 rounded-lg p-5">
          {activeRun ? (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-100">
                <div className="min-w-0">
                  <div className="flex items-center gap-3 flex-wrap">
                    <h2 className="text-sm font-semibold text-slate-900 font-mono truncate">
                      {activeRun.decodedKey}
                    </h2>
                    <OutcomeLabel outcome={activeRun.outcome} />
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 mt-1 tabular-nums">
                    <span>{formatBytes(activeRun.sizeBytes)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{activeRun.contentType}</span>
                    <span aria-hidden="true">·</span>
                    <span>{activeRun.totalDurationMs} ms total</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatUtcTimestamp(activeRun.startedAt)}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {activeRun.dynamoDbItemId && (
                    <button
                      type="button"
                      onClick={() => onNavigate('dynamodb')}
                      className="text-xs font-medium text-slate-700 hover:text-slate-900 underline underline-offset-4 whitespace-nowrap cursor-pointer"
                    >
                      View DynamoDB
                    </button>
                  )}
                  {activeRun.cloudWatchLogId && (
                    <button
                      type="button"
                      onClick={() => onNavigate('cloudwatch')}
                      className="text-xs font-medium text-slate-700 hover:text-slate-900 underline underline-offset-4 whitespace-nowrap cursor-pointer"
                    >
                      View Logs
                    </button>
                  )}
                </div>
              </div>

              {/* Raw vs decoded key highlight when different */}
              {activeRun.rawS3Key !== activeRun.decodedKey && (
                <div className="mt-4 px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-md text-xs text-slate-700">
                  <span className="font-semibold text-slate-900">unquote_plus decoded: </span>
                  <code className="font-mono text-slate-600">{activeRun.rawS3Key}</code>
                  <span className="mx-1.5 text-slate-400">→</span>
                  <code className="font-mono text-slate-900 font-medium">{activeRun.decodedKey}</code>
                </div>
              )}

              {/* Step-by-step trace table */}
              <div className="mt-4 divide-y divide-slate-100">
                {activeRun.steps.map((step, index) => {
                  const isHiddenDuringRun = isRunning && index > activeStageIndex;
                  if (isHiddenDuringRun) return null;
                  return (
                    <div
                      key={step.stage}
                      className="py-2.5 grid grid-cols-1 sm:grid-cols-[165px_1fr_64px] gap-1 sm:gap-4 items-baseline animate-step-in"
                    >
                      <span className="text-xs font-semibold text-slate-800 whitespace-nowrap">
                        {step.label}
                      </span>
                      <span
                        className={`text-xs leading-relaxed ${
                          step.status === 'error'
                            ? 'text-red-700 font-medium'
                            : step.status === 'warning'
                            ? 'text-amber-800'
                            : step.status === 'skipped'
                            ? 'text-slate-400'
                            : 'text-slate-700'
                        }`}
                      >
                        {step.detail}
                      </span>
                      <span className="text-xs font-mono tabular-nums text-slate-500 sm:text-right">
                        {step.durationMs > 0 ? `${step.durationMs} ms` : '—'}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Equivalent AWS CLI command */}
              <div className="mt-5 pt-4 border-t border-slate-100">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600">
                    <Terminal className="w-3.5 h-3.5" aria-hidden="true" />
                    Equivalent AWS CLI command
                  </span>
                  <CopyButton text={activeRun.cliCommand} label="Copy command" />
                </div>
                <pre className="bg-slate-900 text-slate-100 text-xs font-mono rounded-md px-3.5 py-2.5 overflow-x-auto">
                  {activeRun.cliCommand}
                </pre>
              </div>

              {/* Collapsible S3 Event JSON */}
              <div className="mt-3">
                <button
                  type="button"
                  onClick={() => setShowEventJson((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  {showEventJson ? (
                    <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  Raw S3 event JSON payload
                </button>
                {showEventJson && (
                  <div className="mt-2 relative">
                    <div className="flex justify-end mb-1.5">
                      <CopyButton
                        text={JSON.stringify(activeRun.s3EventJson, null, 2)}
                        label="Copy JSON"
                      />
                    </div>
                    <pre className="bg-slate-900 text-slate-100 text-xs font-mono rounded-md p-3.5 overflow-x-auto max-h-64">
                      {JSON.stringify(activeRun.s3EventJson, null, 2)}
                    </pre>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="py-12 text-center">
              <p className="text-sm font-medium text-slate-900">No executions yet</p>
              <p className="text-xs text-slate-500 mt-1">
                Upload a local file or run one of the verification scenarios to see the full step-by-step trace.
              </p>
              <button
                type="button"
                onClick={() => onRunScenario(TEST_SCENARIOS[0])}
                className="mt-4 px-4 py-2 text-xs font-semibold text-white bg-orange-700 hover:bg-orange-800 rounded-md transition-colors cursor-pointer"
              >
                Run sample upload
              </button>
            </div>
          )}
        </section>

        {/* Recent Executions History */}
        <section className="xl:col-span-4 bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-baseline justify-between gap-2 mb-3">
            <h2 className="text-sm font-semibold text-slate-900">Recent runs</h2>
            <span className="text-xs text-slate-500 tabular-nums">{runs.length} total</span>
          </div>

          {runs.length === 0 ? (
            <p className="text-xs text-slate-500 py-8 text-center">
              Execution history will appear here after your first upload.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 max-h-[420px] overflow-y-auto -mx-1 px-1">
              {runs.slice(0, 15).map((run) => {
                const isSelected = activeRun?.id === run.id;
                return (
                  <button
                    key={run.id}
                    type="button"
                    onClick={() => onSelectRun(run.id)}
                    className={`w-full text-left py-2.5 px-2.5 rounded-md transition-colors cursor-pointer ${
                      isSelected ? 'bg-slate-100' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-medium text-slate-900 truncate">
                        {run.decodedKey}
                      </span>
                      <OutcomeLabel outcome={run.outcome} />
                    </div>
                    <div className="flex items-center gap-2 text-[11px] text-slate-500 mt-1 tabular-nums">
                      <span>{formatBytes(run.sizeBytes)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{run.totalDurationMs} ms</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">
                        {formatUtcTimestamp(run.startedAt).split(' ')[1]} UTC
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
