/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  Bell,
  ClipboardCheck,
  Database,
  Menu,
  ScrollText,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import {
  NavSection,
  PipelineConfig,
  PipelineState,
  TestScenario,
} from './types/pipeline';
import {
  TEST_SCENARIOS,
  createEmptyState,
  loadPersistedState,
  persistState,
  simulatePipeline,
} from './lib/pipeline';
import { TestWorkbench } from './components/TestWorkbench';
import { DynamoDbView } from './components/DynamoDbView';
import { SnsView } from './components/SnsView';
import { CloudWatchView } from './components/CloudWatchView';
import { IamConfigView } from './components/IamConfigView';
import { TestMatrixView } from './components/TestMatrixView';

const NAV_ITEMS: {
  id: NavSection;
  label: string;
  Icon: typeof Activity;
}[] = [
  { id: 'workbench', label: 'Test Workbench', Icon: Activity },
  { id: 'dynamodb', label: 'DynamoDB Table', Icon: Database },
  { id: 'sns', label: 'SNS Notifications', Icon: Bell },
  { id: 'cloudwatch', label: 'CloudWatch Logs', Icon: ScrollText },
  { id: 'iam', label: 'IAM & Config', Icon: ShieldCheck },
  { id: 'matrix', label: 'Test Matrix', Icon: ClipboardCheck },
];

export default function App() {
  const [initialState] = useState<PipelineState>(() => loadPersistedState());
  const [state, setState] = useState<PipelineState>(initialState);
  const [activeSection, setActiveSection] = useState<NavSection>('workbench');
  const [selectedRunId, setSelectedRunId] = useState<string | null>(
    initialState.runs[0]?.id ?? null
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  // Live trace animation state
  const [isRunning, setIsRunning] = useState(false);
  const [activeStageIndex, setActiveStageIndex] = useState<number>(99);
  const timersRef = useRef<number[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    persistState(state);
  }, [state]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  const clearTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  const applySimulation = useCallback(
    (
      payload: {
        fileName: string;
        prefix: string;
        sizeBytes: number;
        contentType?: string;
        preserveEncodedKey?: boolean;
        overrideIam?: Partial<PipelineConfig['iam']>;
        scenarioId?: string;
        previewDataUrl?: string;
        previewText?: string;
      },
      expectedScenario?: TestScenario,
      animate = true
    ) => {
      clearTimers();

      const result = simulatePipeline(payload, state.config, expectedScenario);
      const stepCount = result.run.steps.length;

      setState((prev) => ({
        ...prev,
        runs: [result.run, ...prev.runs].slice(0, 60),
        dynamoDbItems: result.dynamoDbItem
          ? [result.dynamoDbItem, ...prev.dynamoDbItems]
          : prev.dynamoDbItems,
        snsNotifications: result.snsNotification
          ? [result.snsNotification, ...prev.snsNotifications]
          : prev.snsNotifications,
        cloudWatchLogs: result.cloudWatchLog
          ? [result.cloudWatchLog, ...prev.cloudWatchLogs]
          : prev.cloudWatchLogs,
        verifications: result.verification
          ? {
              ...prev.verifications,
              [result.verification.scenarioId]: result.verification,
            }
          : prev.verifications,
      }));
      setSelectedRunId(result.run.id);

      const prefersReduced =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      if (!animate || prefersReduced) {
        setIsRunning(false);
        setActiveStageIndex(stepCount);
        return;
      }

      setIsRunning(true);
      setActiveStageIndex(0);
      for (let i = 1; i < stepCount; i++) {
        const timer = window.setTimeout(() => {
          setActiveStageIndex(i);
        }, i * 165);
        timersRef.current.push(timer);
      }
      const finishTimer = window.setTimeout(() => {
        setIsRunning(false);
        setActiveStageIndex(stepCount);
      }, stepCount * 165 + 40);
      timersRef.current.push(finishTimer);
    },
    [state.config]
  );

  const handleRunScenario = useCallback(
    (scenario: TestScenario) => {
      applySimulation(
        {
          fileName: scenario.fileName,
          prefix: scenario.prefix,
          sizeBytes: scenario.sizeBytes,
          contentType: scenario.contentType,
          preserveEncodedKey: scenario.preserveEncodedKey,
          overrideIam: scenario.overrideIam,
          scenarioId: scenario.id,
        },
        scenario,
        true
      );
    },
    [applySimulation]
  );

  const handleRunAllScenarios = useCallback(() => {
    clearTimers();
    setState((prev) => {
      let nextRuns = [...prev.runs];
      let nextItems = [...prev.dynamoDbItems];
      let nextSns = [...prev.snsNotifications];
      let nextLogs = [...prev.cloudWatchLogs];
      const nextVerifications = { ...prev.verifications };
      let latestRunId: string | null = null;

      for (const scenario of TEST_SCENARIOS) {
        const res = simulatePipeline(
          {
            fileName: scenario.fileName,
            prefix: scenario.prefix,
            sizeBytes: scenario.sizeBytes,
            contentType: scenario.contentType,
            preserveEncodedKey: scenario.preserveEncodedKey,
            overrideIam: scenario.overrideIam,
            scenarioId: scenario.id,
          },
          prev.config,
          scenario
        );
        nextRuns = [res.run, ...nextRuns];
        if (res.dynamoDbItem) nextItems = [res.dynamoDbItem, ...nextItems];
        if (res.snsNotification) nextSns = [res.snsNotification, ...nextSns];
        if (res.cloudWatchLog) nextLogs = [res.cloudWatchLog, ...nextLogs];
        if (res.verification) {
          nextVerifications[res.verification.scenarioId] = res.verification;
        }
        latestRunId = res.run.id;
      }

      if (latestRunId) {
        setSelectedRunId(latestRunId);
      }

      return {
        ...prev,
        runs: nextRuns.slice(0, 60),
        dynamoDbItems: nextItems,
        snsNotifications: nextSns,
        cloudWatchLogs: nextLogs,
        verifications: nextVerifications,
      };
    });
    setActiveStageIndex(99);
    setIsRunning(false);
  }, []);

  const handleUploadTrigger = () => {
    if (activeSection !== 'workbench') {
      setActiveSection('workbench');
      window.setTimeout(() => {
        fileInputRef.current?.click();
      }, 60);
    } else {
      fileInputRef.current?.click();
    }
  };

  const handleResetData = () => {
    clearTimers();
    setState((prev) => createEmptyState(prev.config));
    setSelectedRunId(null);
    setIsRunning(false);
    setActiveStageIndex(99);
    setConfirmResetOpen(false);
  };

  const currentNav = NAV_ITEMS.find((item) => item.id === activeSection)!;

  const badgeCountFor = (id: NavSection): number | null => {
    switch (id) {
      case 'dynamodb':
        return state.dynamoDbItems.length;
      case 'sns':
        return state.snsNotifications.length;
      case 'cloudwatch':
        return state.cloudWatchLogs.length;
      case 'matrix':
        return Object.values(state.verifications).filter((v) => v.passed).length;
      default:
        return null;
    }
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200">
      <div className="h-14 px-5 flex items-center justify-between border-b border-slate-200 shrink-0">
        <span className="font-display text-sm font-bold tracking-tight text-slate-900 whitespace-nowrap">
          Serverless File Pipeline
        </span>
        <button
          type="button"
          aria-label="Close navigation"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto">
        {NAV_ITEMS.map(({ id, label, Icon }) => {
          const isActive = activeSection === id;
          const count = badgeCountFor(id);
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                setActiveSection(id);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isActive
                  ? 'bg-slate-100 text-slate-900 font-semibold'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <span className="inline-flex items-center gap-2.5 min-w-0 truncate">
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActive ? 'text-orange-700' : 'text-slate-400'
                  }`}
                  aria-hidden="true"
                />
                <span className="truncate">{label}</span>
              </span>
              {count !== null && (
                <span className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0">
                  {id === 'matrix' ? `${count}/${TEST_SCENARIOS.length}` : count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="px-5 py-4 border-t border-slate-200 text-[11px] text-slate-500 space-y-1 shrink-0">
        <p className="font-medium text-slate-700">Interactive local simulator</p>
        <p className="leading-relaxed">
          All uploads and AWS service states persist locally in your browser.
        </p>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#f7f8fa] text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-60 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/35"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <div className="relative w-64 max-w-[82vw] h-full">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb left, 2 concise actions right */}
        <header className="h-14 sticky top-0 z-30 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 text-slate-600 hover:text-slate-900 rounded-md cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-xs text-slate-500 min-w-0 truncate">
              <span className="hidden sm:inline whitespace-nowrap">Pipeline</span>
              <span className="hidden sm:inline text-slate-300" aria-hidden="true">
                /
              </span>
              <h1 className="text-sm font-semibold text-slate-900 truncate whitespace-nowrap">
                {currentNav.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setConfirmResetOpen(true)}
              className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 border border-slate-200 bg-white hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Reset data
            </button>
            <button
              type="button"
              onClick={handleUploadTrigger}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-orange-700 hover:bg-orange-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              Upload file
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 w-full max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {activeSection === 'workbench' && (
            <TestWorkbench
              config={state.config}
              runs={state.runs}
              selectedRunId={selectedRunId}
              activeStageIndex={activeStageIndex}
              isRunning={isRunning}
              onSelectRun={(id) => {
                setSelectedRunId(id);
                setActiveStageIndex(99);
                setIsRunning(false);
              }}
              onRunCustomUpload={(payload) => applySimulation(payload, undefined, true)}
              onRunScenario={handleRunScenario}
              onNavigate={setActiveSection}
              fileInputRef={fileInputRef}
            />
          )}

          {activeSection === 'dynamodb' && (
            <DynamoDbView
              config={state.config}
              items={state.dynamoDbItems}
              onDeleteItem={(id) =>
                setState((prev) => ({
                  ...prev,
                  dynamoDbItems: prev.dynamoDbItems.filter((item) => item.id !== id),
                }))
              }
              onGoToWorkbench={() => setActiveSection('workbench')}
            />
          )}

          {activeSection === 'sns' && (
            <SnsView
              config={state.config}
              notifications={state.snsNotifications}
              onAddSubscriber={(email) =>
                setState((prev) => ({
                  ...prev,
                  config: {
                    ...prev.config,
                    subscribers: [...prev.config.subscribers, email],
                  },
                }))
              }
              onRemoveSubscriber={(email) =>
                setState((prev) => ({
                  ...prev,
                  config: {
                    ...prev.config,
                    subscribers: prev.config.subscribers.filter((e) => e !== email),
                  },
                }))
              }
              onGoToWorkbench={() => setActiveSection('workbench')}
            />
          )}

          {activeSection === 'cloudwatch' && (
            <CloudWatchView
              config={state.config}
              logs={state.cloudWatchLogs}
              onGoToWorkbench={() => setActiveSection('workbench')}
            />
          )}

          {activeSection === 'iam' && (
            <IamConfigView
              config={state.config}
              onUpdateConfig={(nextConfig) =>
                setState((prev) => ({ ...prev, config: nextConfig }))
              }
            />
          )}

          {activeSection === 'matrix' && (
            <TestMatrixView
              config={state.config}
              verifications={state.verifications}
              isRunning={isRunning}
              onRunScenario={handleRunScenario}
              onRunAllScenarios={handleRunAllScenarios}
              onInspectRun={(runId) => {
                setSelectedRunId(runId);
                setActiveStageIndex(99);
                setIsRunning(false);
                setActiveSection('workbench');
              }}
              onNavigate={setActiveSection}
            />
          )}
        </main>
      </div>

      {/* Inline Reset Confirmation Modal (avoids window.confirm) */}
      {confirmResetOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-dialog-title"
        >
          <div className="bg-white border border-slate-200 rounded-lg max-w-sm w-full p-5 shadow-lg">
            <h2 id="reset-dialog-title" className="text-sm font-semibold text-slate-900">
              Clear simulated pipeline data?
            </h2>
            <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
              This removes all DynamoDB records, SNS emails, CloudWatch logs, execution traces, and test verification results. Your IAM and resource settings will be kept.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmResetOpen(false)}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleResetData}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-md cursor-pointer"
              >
                Clear data
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
