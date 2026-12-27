import { useState } from 'react';
import { Mail, Plus, X } from 'lucide-react';
import { PipelineConfig, SnsNotification } from '../types/pipeline';
import { formatBytes, formatUtcTimestamp, getTopicArn } from '../lib/pipeline';
import { CopyButton } from './ui/CopyButton';

interface SnsViewProps {
  config: PipelineConfig;
  notifications: SnsNotification[];
  onAddSubscriber: (email: string) => void;
  onRemoveSubscriber: (email: string) => void;
  onGoToWorkbench: () => void;
}

export function SnsView({
  config,
  notifications,
  onAddSubscriber,
  onRemoveSubscriber,
  onGoToWorkbench,
}: SnsViewProps) {
  const [selectedId, setSelectedId] = useState<string | null>(
    notifications[0]?.id ?? null
  );
  const [newEmail, setNewEmail] = useState('');
  const [emailError, setEmailError] = useState('');

  const selected =
    notifications.find((n) => n.id === selectedId) ?? notifications[0] ?? null;

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newEmail.trim().toLowerCase();
    if (!cleaned || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)) {
      setEmailError('Enter a valid email address.');
      return;
    }
    if (config.subscribers.includes(cleaned)) {
      setEmailError('This email is already subscribed.');
      return;
    }
    setEmailError('');
    onAddSubscriber(cleaned);
    setNewEmail('');
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">
          Topic: <span className="font-mono">{config.snsTopicName}</span>
        </h2>
        <p className="text-xs text-slate-500 mt-1 font-mono break-all">
          {getTopicArn(config)} · Protocol: email · {config.subscribers.length} subscriber
          {config.subscribers.length === 1 ? '' : 's'}
        </p>
      </div>

      {/* Subscriber Management Panel */}
      <section className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-semibold text-slate-900">Email subscribers</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Valid document uploads deliver completion alerts to every confirmed address below.
            </p>

            {config.subscribers.length === 0 ? (
              <p className="text-xs text-amber-700 mt-3">
                No subscribers configured — SNS publish calls will succeed without delivering email alerts.
              </p>
            ) : (
              <div className="mt-3 divide-y divide-slate-100 max-w-xl">
                {config.subscribers.map((email) => (
                  <div
                    key={email}
                    className="py-1.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <span className="font-mono text-slate-800">{email}</span>
                    <button
                      type="button"
                      onClick={() => onRemoveSubscriber(email)}
                      className="text-slate-400 hover:text-red-700 inline-flex items-center gap-1 cursor-pointer"
                      aria-label={`Remove subscriber ${email}`}
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <form onSubmit={handleAdd} className="w-full sm:w-auto sm:min-w-[300px]">
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Add email subscriber
            </label>
            <div className="flex items-center gap-2">
              <input
                type="email"
                value={newEmail}
                onChange={(e) => {
                  setNewEmail(e.target.value);
                  if (emailError) setEmailError('');
                }}
                placeholder="alerts@company.example"
                className="flex-1 px-3 py-2 text-xs bg-white border border-slate-200 rounded-md text-slate-900 focus:border-orange-600 focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                Subscribe
              </button>
            </div>
            {emailError && (
              <p className="text-[11px] text-red-700 mt-1">{emailError}</p>
            )}
          </form>
        </div>
      </section>

      {/* Delivered Alerts Inbox */}
      {notifications.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg py-16 px-6 text-center">
          <Mail className="w-6 h-6 text-slate-400 mx-auto mb-2.5" aria-hidden="true" />
          <p className="text-sm font-medium text-slate-900">No SNS alerts published yet</p>
          <p className="text-xs text-slate-500 mt-1">
            Process a valid file in the Test Workbench to preview the completion email delivered by SNS.
          </p>
          <button
            type="button"
            onClick={onGoToWorkbench}
            className="mt-4 px-4 py-2 text-xs font-semibold text-white bg-orange-700 hover:bg-orange-800 rounded-md transition-colors cursor-pointer"
          >
            Go to Test Workbench
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* List */}
          <div className="xl:col-span-5 bg-white border border-slate-200 rounded-lg divide-y divide-slate-100 overflow-hidden">
            {notifications.map((note) => {
              const isSelected = selected?.id === note.id;
              return (
                <button
                  key={note.id}
                  type="button"
                  onClick={() => setSelectedId(note.id)}
                  className={`w-full text-left p-4 transition-colors cursor-pointer ${
                    isSelected ? 'bg-orange-50/50' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 truncate">
                      {note.subject}
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-slate-500 shrink-0">
                      {formatUtcTimestamp(note.sentAt).split(' ')[1]}
                    </span>
                  </div>
                  <p className="text-xs font-mono text-slate-600 mt-1 truncate">
                    {note.fileKey}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
                    {formatBytes(note.sizeBytes)} · To {note.recipients.length} recipient
                    {note.recipients.length === 1 ? '' : 's'}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Email Preview */}
          {selected && (
            <article className="xl:col-span-7 bg-white border border-slate-200 rounded-lg p-5">
              <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-100">
                <div className="min-w-0">
                  <h3 className="text-base font-semibold text-slate-900">
                    {selected.subject}
                  </h3>
                  <dl className="mt-2.5 grid grid-cols-[72px_1fr] gap-y-1 text-xs">
                    <dt className="text-slate-500">From</dt>
                    <dd className="font-mono text-slate-800 truncate">
                      no-reply@sns.amazonaws.com
                    </dd>
                    <dt className="text-slate-500">To</dt>
                    <dd className="font-mono text-slate-800 break-all">
                      {selected.recipients.length > 0
                        ? selected.recipients.join(', ')
                        : '(no subscribers)'}
                    </dd>
                    <dt className="text-slate-500">Sent</dt>
                    <dd className="font-mono tabular-nums text-slate-700">
                      {formatUtcTimestamp(selected.sentAt)}
                    </dd>
                    <dt className="text-slate-500">MessageId</dt>
                    <dd className="font-mono text-slate-600 break-all">
                      {selected.messageId}
                    </dd>
                  </dl>
                </div>
                <CopyButton text={selected.body} label="Copy body" />
              </div>

              <pre className="mt-4 text-xs font-mono leading-relaxed text-slate-800 bg-slate-50 border border-slate-200 rounded-md p-4 whitespace-pre-wrap">
                {selected.body}
              </pre>
            </article>
          )}
        </div>
      )}
    </div>
  );
}
