import { CheckCircle2, Play, XCircle } from 'lucide-react';
import {
  NavSection,
  PipelineConfig,
  ScenarioVerificationRecord,
  TestScenario,
} from '../types/pipeline';
import { TEST_SCENARIOS, formatUtcTimestamp } from '../lib/pipeline';
import { CopyButton } from './ui/CopyButton';
import { OutcomeLabel } from './ui/OutcomeLabel';

interface TestMatrixViewProps {
  config: PipelineConfig;
  verifications: Record<string, ScenarioVerificationRecord>;
  isRunning: boolean;
  onRunScenario: (scenario: TestScenario) => void;
  onRunAllScenarios: () => void;
  onInspectRun: (runId: string) => void;
  onNavigate: (section: NavSection) => void;
}

export function TestMatrixView({
  config,
  verifications,
  isRunning,
  onRunScenario,
  onRunAllScenarios,
  onInspectRun,
}: TestMatrixViewProps) {
  const passedCount = TEST_SCENARIOS.filter((s) => verifications[s.id]?.passed).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            End-to-end verification matrix
          </h2>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            {passedCount} of {TEST_SCENARIOS.length} scenarios verified in this session.
          </p>
        </div>

        <button
          type="button"
          disabled={isRunning}
          onClick={onRunAllScenarios}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-orange-700 hover:bg-orange-800 disabled:opacity-60 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Play className="w-3.5 h-3.5" aria-hidden="true" />
          Run all tests
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-600">
                <th className="py-2.5 px-4 whitespace-nowrap">Scenario</th>
                <th className="py-2.5 px-3 whitespace-nowrap">AWS CLI command</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Expected result</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Observed / Verification</th>
                <th className="py-2.5 px-4 text-right whitespace-nowrap">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs align-top">
              {TEST_SCENARIOS.map((scenario) => {
                const record = verifications[scenario.id];
                const cli = `aws s3 cp ${scenario.fileName} s3://${config.bucketName}/${scenario.prefix}${scenario.fileName}`;
                return (
                  <tr key={scenario.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3.5 px-4 min-w-[180px]">
                      <p className="font-semibold text-slate-900">{scenario.title}</p>
                      <p className="text-[11px] text-slate-500 mt-0.5">{scenario.description}</p>
                    </td>
                    <td className="py-3.5 px-3 min-w-[260px]">
                      <div className="flex items-start gap-2">
                        <code className="font-mono text-[11px] text-slate-700 bg-slate-50 border border-slate-200 rounded px-2 py-1 break-all">
                          {cli}
                        </code>
                        <CopyButton text={cli} label="Copy" />
                      </div>
                    </td>
                    <td className="py-3.5 px-3 min-w-[200px]">
                      <OutcomeLabel outcome={scenario.expectedOutcome} />
                      <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                        {scenario.expectedResult}
                      </p>
                    </td>
                    <td className="py-3.5 px-3 min-w-[200px]">
                      {record ? (
                        <div>
                          <span
                            className={`inline-flex items-center gap-1 text-xs font-semibold ${
                              record.passed ? 'text-emerald-700' : 'text-red-700'
                            }`}
                          >
                            {record.passed ? (
                              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            ) : (
                              <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                            )}
                            {record.passed ? 'Passed' : 'Mismatch'} ({record.observedOutcome})
                          </span>
                          <p className="text-[11px] text-slate-600 mt-0.5">{record.note}</p>
                          <div className="flex items-center gap-2 mt-1 text-[11px] text-slate-400 font-mono tabular-nums">
                            <span>{formatUtcTimestamp(record.verifiedAt).split(' ')[1]} UTC</span>
                            <span>·</span>
                            <button
                              type="button"
                              onClick={() => onInspectRun(record.runId)}
                              className="text-orange-700 hover:text-orange-800 underline underline-offset-2 font-sans cursor-pointer"
                            >
                              Inspect trace
                            </button>
                          </div>
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400">Not run yet</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        disabled={isRunning}
                        onClick={() => onRunScenario(scenario)}
                        className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50 rounded-md transition-colors cursor-pointer"
                      >
                        Run test
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
