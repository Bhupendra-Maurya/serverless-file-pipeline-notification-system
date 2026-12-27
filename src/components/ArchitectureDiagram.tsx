import {
  Bell,
  Database,
  FileCode2,
  FolderUp,
  ScrollText,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  MinusCircle,
  Loader2,
} from 'lucide-react';
import {
  ExecutionStepTrace,
  NavSection,
  PipelineConfig,
  StageStatus,
} from '../types/pipeline';

interface ArchitectureDiagramProps {
  config: PipelineConfig;
  activeSteps: ExecutionStepTrace[];
  activeStageIndex: number;
  isRunning: boolean;
  onNavigate: (section: NavSection) => void;
}

function getStageStatus(
  stage: ExecutionStepTrace['stage'],
  steps: ExecutionStepTrace[],
  activeStageIndex: number,
  isRunning: boolean
): StageStatus {
  const idx = steps.findIndex((s) => s.stage === stage);
  if (idx === -1) return 'idle';
  if (isRunning && idx === activeStageIndex) return 'running';
  if (isRunning && idx > activeStageIndex) return 'idle';
  return steps[idx].status;
}

function getNodeBorderClass(status: StageStatus): string {
  switch (status) {
    case 'running':
      return 'border-orange-600 bg-orange-50/40';
    case 'success':
      return 'border-emerald-600 bg-white';
    case 'warning':
      return 'border-amber-600 bg-amber-50/30';
    case 'error':
      return 'border-red-600 bg-red-50/30';
    case 'skipped':
      return 'border-dashed border-slate-300 bg-slate-50/70 opacity-75';
    default:
      return 'border-slate-200 bg-white hover:border-slate-300';
  }
}

function getEdgeStroke(status: StageStatus): string {
  switch (status) {
    case 'running':
      return '#c2410c';
    case 'success':
      return '#15803d';
    case 'warning':
      return '#b45309';
    case 'error':
      return '#b91c1c';
    default:
      return '#cbd5e1';
  }
}

function StatusCaption({ status }: { status: StageStatus }) {
  if (status === 'idle') return null;
  if (status === 'running') {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-orange-700">
        <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
        Running
      </span>
    );
  }
  if (status === 'success') {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
        <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
        OK
      </span>
    );
  }
  if (status === 'warning') {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700">
        <AlertTriangle className="w-3 h-3" aria-hidden="true" />
        Filtered
      </span>
    );
  }
  if (status === 'error') {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-red-700">
        <XCircle className="w-3 h-3" aria-hidden="true" />
        Denied
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
      <MinusCircle className="w-3 h-3" aria-hidden="true" />
      Skipped
    </span>
  );
}

export function ArchitectureDiagram({
  config,
  activeSteps,
  activeStageIndex,
  isRunning,
  onNavigate,
}: ArchitectureDiagramProps) {
  const s3Status = getStageStatus('s3', activeSteps, activeStageIndex, isRunning);
  const filterStatus = getStageStatus('filter', activeSteps, activeStageIndex, isRunning);
  const lambdaStatus = getStageStatus('lambda', activeSteps, activeStageIndex, isRunning);
  const ddbStatus = getStageStatus('dynamodb', activeSteps, activeStageIndex, isRunning);
  const snsStatus = getStageStatus('sns', activeSteps, activeStageIndex, isRunning);
  const cwStatus = getStageStatus('cloudwatch', activeSteps, activeStageIndex, isRunning);

  const iamDeniedCount = Object.values(config.iam).filter((v) => !v).length;

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-5">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Event-driven pipeline trace
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Click any downstream service to inspect its records, alerts, logs, or permissions.
          </p>
        </div>
        <div className="text-xs text-slate-500 font-mono tabular-nums">
          Prefix: {config.s3PrefixFilter || '/'} · Region: {config.region}
        </div>
      </div>

      {/* Horizontal flow on desktop, vertical stack on narrow screens */}
      <div className="relative">
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_44px_1.05fr_56px_1fr] gap-3 lg:gap-0 items-center">
          {/* Column 1: Amazon S3 */}
          <div className="flex flex-col gap-2">
            <div
              className={`border rounded-lg p-3.5 transition-colors duration-200 ${getNodeBorderClass(
                s3Status === 'idle' ? filterStatus : s3Status
              )}`}
            >
              <div className="flex items-start justify-between gap-2 mb-1.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                  <FolderUp className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />
                  Amazon S3
                </span>
                <StatusCaption
                  status={
                    filterStatus === 'warning' || filterStatus === 'running'
                      ? filterStatus
                      : s3Status
                  }
                />
              </div>
              <p className="font-mono text-xs text-slate-600 truncate" title={config.bucketName}>
                {config.bucketName}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                Filter: <span className="font-mono">{config.s3PrefixFilter || '(all)'}</span> ·{' '}
                s3:ObjectCreated:*
              </p>
            </div>
          </div>

          {/* Connector 1 */}
          <div className="hidden lg:flex items-center justify-center" aria-hidden="true">
            <svg width="44" height="24" viewBox="0 0 44 24" className="overflow-visible">
              <line
                x1="0"
                y1="12"
                x2="38"
                y2="12"
                stroke={getEdgeStroke(filterStatus)}
                strokeWidth="1.75"
                strokeDasharray={filterStatus === 'running' ? '4 4' : undefined}
                className={filterStatus === 'running' ? 'animate-flow-dash' : undefined}
              />
              <polyline
                points="33,7 39,12 33,17"
                fill="none"
                stroke={getEdgeStroke(filterStatus)}
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>

          {/* Column 2: Lambda + IAM */}
          <div className="flex flex-col gap-2">
            <div
              className={`border rounded-lg p-3.5 transition-colors duration-200 ${getNodeBorderClass(
                lambdaStatus
              )}`}
            >
              <div className="flex items-start justify-between gap-2 mb-1.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                  <FileCode2 className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />
                  AWS Lambda
                </span>
                <StatusCaption status={lambdaStatus} />
              </div>
              <p className="font-mono text-xs text-slate-600 truncate">
                {config.lambdaFunctionName}
              </p>
              <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
                Python · {config.lambdaMemoryMb} MB · unquote_plus
              </p>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('iam')}
              className={`text-left border rounded-md px-3 py-2 transition-colors cursor-pointer ${
                iamDeniedCount > 0 || !config.s3EventPermissionEnabled
                  ? 'border-amber-300 bg-amber-50/40 hover:bg-amber-50'
                  : 'border-slate-200 bg-slate-50/70 hover:bg-slate-100/70'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-800">
                  <ShieldCheck className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />
                  IAM Execution Role
                </span>
                <span
                  className={`text-[11px] font-medium tabular-nums ${
                    iamDeniedCount > 0 ? 'text-amber-700' : 'text-slate-500'
                  }`}
                >
                  {4 - iamDeniedCount}/4 allowed
                </span>
              </div>
            </button>
          </div>

          {/* Connector 2: Fan-out SVG */}
          <div className="hidden lg:flex items-center justify-center self-stretch" aria-hidden="true">
            <svg width="56" height="196" viewBox="0 0 56 196" className="overflow-visible">
              {/* Top branch: DynamoDB */}
              <path
                d="M 0 98 C 26 98, 26 30, 50 30"
                fill="none"
                stroke={getEdgeStroke(ddbStatus)}
                strokeWidth="1.5"
                strokeDasharray={ddbStatus === 'running' ? '4 4' : undefined}
                className={ddbStatus === 'running' ? 'animate-flow-dash' : undefined}
              />
              <polyline
                points="46,26 51,30 46,34"
                fill="none"
                stroke={getEdgeStroke(ddbStatus)}
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {/* Middle branch: SNS */}
              <line
                x1="0"
                y1="98"
                x2="50"
                y2="98"
                stroke={getEdgeStroke(snsStatus)}
                strokeWidth="1.5"
                strokeDasharray={snsStatus === 'running' ? '4 4' : undefined}
                className={snsStatus === 'running' ? 'animate-flow-dash' : undefined}
              />
              <polyline
                points="46,94 51,98 46,102"
                fill="none"
                stroke={getEdgeStroke(snsStatus)}
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {/* Bottom branch: CloudWatch */}
              <path
                d="M 0 98 C 26 98, 26 166, 50 166"
                fill="none"
                stroke={getEdgeStroke(cwStatus)}
                strokeWidth="1.5"
                strokeDasharray={cwStatus === 'running' ? '4 4' : undefined}
                className={cwStatus === 'running' ? 'animate-flow-dash' : undefined}
              />
              <polyline
                points="46,162 51,166 46,170"
                fill="none"
                stroke={getEdgeStroke(cwStatus)}
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>

          {/* Column 3: Targets */}
          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('dynamodb')}
              className={`text-left border rounded-lg px-3.5 py-2.5 transition-colors duration-200 cursor-pointer ${getNodeBorderClass(
                ddbStatus
              )}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                  <Database className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />
                  DynamoDB
                </span>
                <StatusCaption status={ddbStatus} />
              </div>
              <p className="font-mono text-[11px] text-slate-500 mt-0.5 truncate">
                {config.tableName}
              </p>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('sns')}
              className={`text-left border rounded-lg px-3.5 py-2.5 transition-colors duration-200 cursor-pointer ${getNodeBorderClass(
                snsStatus
              )}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                  <Bell className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />
                  Amazon SNS
                </span>
                <StatusCaption status={snsStatus} />
              </div>
              <p className="font-mono text-[11px] text-slate-500 mt-0.5 truncate">
                {config.snsTopicName} · {config.subscribers.length} email
                {config.subscribers.length === 1 ? '' : 's'}
              </p>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('cloudwatch')}
              className={`text-left border rounded-lg px-3.5 py-2.5 transition-colors duration-200 cursor-pointer ${getNodeBorderClass(
                cwStatus
              )}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                  <ScrollText className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />
                  CloudWatch Logs
                </span>
                <StatusCaption status={cwStatus} />
              </div>
              <p className="font-mono text-[11px] text-slate-500 mt-0.5 truncate">
                /aws/lambda/{config.lambdaFunctionName}
              </p>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
