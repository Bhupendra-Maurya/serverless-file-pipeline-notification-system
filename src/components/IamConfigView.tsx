import { useMemo, useState } from 'react';
import { Plus, RotateCcw, X } from 'lucide-react';
import { IamPermissions, PipelineConfig } from '../types/pipeline';
import { DEFAULT_CONFIG, getLogGroupName, getTableArn, getTopicArn, normalizePrefix } from '../lib/pipeline';
import { buildIamPolicyJson, buildLambdaPythonCode } from '../lib/codeTemplates';
import { CopyButton } from './ui/CopyButton';

interface IamConfigViewProps {
  config: PipelineConfig;
  onUpdateConfig: (next: PipelineConfig) => void;
}

const IAM_ITEMS: {
  key: keyof IamPermissions;
  action: string;
  label: string;
  description: string;
}[] = [
  {
    key: 's3GetObject',
    action: 's3:GetObject',
    label: 'Read uploaded S3 objects',
    description: 'Scoped strictly to the configured bucket prefix.',
  },
  {
    key: 'dynamodbPutItem',
    action: 'dynamodb:PutItem',
    label: 'Write metadata to DynamoDB',
    description: 'Toggle off to simulate AccessDeniedException on table writes.',
  },
  {
    key: 'snsPublish',
    action: 'sns:Publish',
    label: 'Publish SNS completion alerts',
    description: 'Toggle off to test post-write notification failure logging.',
  },
  {
    key: 'logsPutLogEvents',
    action: 'logs:PutLogEvents',
    label: 'Emit CloudWatch Logs',
    description: 'Required for structured PROCESSED, REJECTED, and ERROR output.',
  },
];

export function IamConfigView({ config, onUpdateConfig }: IamConfigViewProps) {
  const [extInput, setExtInput] = useState('');
  const [codeTab, setCodeTab] = useState<'iam' | 'python'>('iam');

  const iamJson = useMemo(() => buildIamPolicyJson(config), [config]);
  const pythonCode = useMemo(() => buildLambdaPythonCode(config), [config]);

  const toggleIam = (key: keyof IamPermissions) => {
    onUpdateConfig({
      ...config,
      iam: {
        ...config.iam,
        [key]: !config.iam[key],
      },
    });
  };

  const handleAddExtension = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = extInput.trim().toLowerCase();
    if (!raw) return;
    const normalized = raw.startsWith('.') ? raw : `.${raw}`;
    if (!/^\.[a-z0-9]{1,10}$/.test(normalized)) return;
    if (config.allowedExtensions.includes(normalized)) {
      setExtInput('');
      return;
    }
    onUpdateConfig({
      ...config,
      allowedExtensions: [...config.allowedExtensions, normalized],
    });
    setExtInput('');
  };

  const handleRemoveExtension = (ext: string) => {
    onUpdateConfig({
      ...config,
      allowedExtensions: config.allowedExtensions.filter((e) => e !== ext),
    });
  };

  const prefix = normalizePrefix(config.s3PrefixFilter);

  const resourceArnFor = (key: keyof IamPermissions) => {
    switch (key) {
      case 's3GetObject':
        return `arn:aws:s3:::${config.bucketName}/${prefix}*`;
      case 'dynamodbPutItem':
        return getTableArn(config);
      case 'snsPublish':
        return getTopicArn(config);
      case 'logsPutLogEvents':
        return `arn:aws:logs:${config.region}:${config.accountId}:log-group:${getLogGroupName(config)}:*`;
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            IAM permissions and pipeline configuration
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Toggle scoped role actions to test least-privilege failures, or inspect the generated policy and handler code.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onUpdateConfig({ ...DEFAULT_CONFIG, iam: { ...DEFAULT_CONFIG.iam } })}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          Restore defaults
        </button>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left column: IAM toggles + Pipeline settings */}
        <div className="xl:col-span-6 space-y-6">
          {/* IAM Execution Role */}
          <section className="bg-white border border-slate-200 rounded-lg p-5">
            <h3 className="text-sm font-semibold text-slate-900">
              Lambda IAM execution role
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 mb-3">
              Each action is granted only on its exact resource ARN.
            </p>

            <div className="divide-y divide-slate-100">
              {IAM_ITEMS.map((item) => {
                const enabled = config.iam[item.key];
                return (
                  <label
                    key={item.key}
                    className="py-3 flex items-start justify-between gap-4 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-semibold text-slate-900">
                          {item.label}
                        </span>
                        <code className="text-[11px] font-mono text-slate-500">
                          {item.action}
                        </code>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">{item.description}</p>
                      <p className="text-[11px] font-mono text-slate-400 mt-0.5 break-all">
                        {resourceArnFor(item.key)}
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={enabled}
                      onChange={() => toggleIam(item.key)}
                      className="mt-1 h-4 w-4 rounded border-slate-300 text-orange-700 focus:ring-orange-600 shrink-0 cursor-pointer"
                    />
                  </label>
                );
              })}

              {/* Resource-based S3 invoke policy */}
              <label className="py-3 flex items-start justify-between gap-4 cursor-pointer">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-semibold text-slate-900">
                      Allow S3 to invoke Lambda
                    </span>
                    <code className="text-[11px] font-mono text-slate-500">
                      lambda:InvokeFunction
                    </code>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Resource-based policy on the function. Disable to reproduce Scenario A (S3 upload never triggers Lambda).
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={config.s3EventPermissionEnabled}
                  onChange={() =>
                    onUpdateConfig({
                      ...config,
                      s3EventPermissionEnabled: !config.s3EventPermissionEnabled,
                    })
                  }
                  className="mt-1 h-4 w-4 rounded border-slate-300 text-orange-700 focus:ring-orange-600 shrink-0 cursor-pointer"
                />
              </label>
            </div>
          </section>

          {/* Resource & Validation Settings */}
          <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900">
              Resource names and validation rules
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  S3 bucket name
                </label>
                <input
                  type="text"
                  value={config.bucketName}
                  onChange={(e) =>
                    onUpdateConfig({ ...config, bucketName: e.target.value.trim() || 'upload-bucket' })
                  }
                  className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-md focus:border-orange-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  S3 event prefix filter
                </label>
                <input
                  type="text"
                  value={config.s3PrefixFilter}
                  onChange={(e) =>
                    onUpdateConfig({ ...config, s3PrefixFilter: e.target.value })
                  }
                  placeholder="uploads/"
                  className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-md focus:border-orange-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  DynamoDB table name
                </label>
                <input
                  type="text"
                  value={config.tableName}
                  onChange={(e) =>
                    onUpdateConfig({ ...config, tableName: e.target.value.trim() || 'FileMetadata' })
                  }
                  className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-md focus:border-orange-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  SNS topic name
                </label>
                <input
                  type="text"
                  value={config.snsTopicName}
                  onChange={(e) =>
                    onUpdateConfig({ ...config, snsTopicName: e.target.value.trim() || 'file-alerts' })
                  }
                  className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-md focus:border-orange-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  AWS region
                </label>
                <input
                  type="text"
                  value={config.region}
                  onChange={(e) =>
                    onUpdateConfig({ ...config, region: e.target.value.trim() || 'us-east-1' })
                  }
                  className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-md focus:border-orange-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Lambda memory (MB)
                </label>
                <select
                  value={config.lambdaMemoryMb}
                  onChange={(e) =>
                    onUpdateConfig({ ...config, lambdaMemoryMb: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-md focus:border-orange-600 focus:outline-none"
                >
                  <option value={128}>128 MB</option>
                  <option value={256}>256 MB</option>
                  <option value={512}>512 MB</option>
                  <option value={1024}>1024 MB</option>
                </select>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100">
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Allowed file extensions (<code className="font-mono">ALLOWED_EXTS</code>)
              </label>
              <div className="flex flex-wrap items-center gap-2 mb-2.5">
                {config.allowedExtensions.map((ext) => (
                  <button
                    key={ext}
                    type="button"
                    onClick={() => handleRemoveExtension(ext)}
                    title={`Remove ${ext}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-mono bg-slate-100 hover:bg-red-50 hover:text-red-700 text-slate-800 rounded transition-colors cursor-pointer"
                  >
                    {ext}
                    <X className="w-3 h-3" aria-hidden="true" />
                  </button>
                ))}
              </div>
              <form onSubmit={handleAddExtension} className="flex items-center gap-2 max-w-xs">
                <input
                  type="text"
                  value={extInput}
                  onChange={(e) => setExtInput(e.target.value)}
                  placeholder=".webp"
                  className="flex-1 px-3 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-md focus:border-orange-600 focus:outline-none"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md whitespace-nowrap cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  Add
                </button>
              </form>
            </div>
          </section>
        </div>

        {/* Right column: Live Policy / Python code + Troubleshooting */}
        <div className="xl:col-span-6 space-y-6">
          <section className="bg-white border border-slate-200 rounded-lg p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
              <div className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-md">
                <button
                  type="button"
                  onClick={() => setCodeTab('iam')}
                  className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    codeTab === 'iam'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  IAM Policy JSON
                </button>
                <button
                  type="button"
                  onClick={() => setCodeTab('python')}
                  className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    codeTab === 'python'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  lambda_function.py
                </button>
              </div>
              <CopyButton
                text={codeTab === 'iam' ? iamJson : pythonCode}
                label={codeTab === 'iam' ? 'Copy policy' : 'Copy handler'}
              />
            </div>

            <pre className="bg-slate-900 text-slate-100 text-xs font-mono rounded-md p-4 overflow-x-auto max-h-[440px] leading-relaxed">
              {codeTab === 'iam' ? iamJson : pythonCode}
            </pre>
          </section>

          <section className="bg-white border border-slate-200 rounded-lg p-5">
            <h3 className="text-sm font-semibold text-slate-900 mb-3">
              Failure scenarios and troubleshooting
            </h3>
            <div className="divide-y divide-slate-100 text-xs space-y-0">
              <div className="pb-3">
                <p className="font-semibold text-slate-900">
                  Scenario A: File upload never triggers Lambda
                </p>
                <p className="text-slate-600 mt-1 leading-relaxed">
                  Confirm the object key starts with{' '}
                  <code className="font-mono">{config.s3PrefixFilter || 'uploads/'}</code>, verify
                  the S3 invoke permission exists in the Lambda resource-based policy, and check the
                  bucket Event notifications target ARN and region.
                </p>
              </div>
              <div className="py-3">
                <p className="font-semibold text-slate-900">
                  Scenario B: AccessDeniedException on DynamoDB or SNS
                </p>
                <p className="text-slate-600 mt-1 leading-relaxed">
                  Open <code className="font-mono">{getLogGroupName(config)}</code> in CloudWatch
                  Logs to inspect the denied action and resource ARN, then match{' '}
                  <code className="font-mono">TABLE_NAME</code> and{' '}
                  <code className="font-mono">SNS_TOPIC_ARN</code> against the IAM role policy.
                </p>
              </div>
              <div className="pt-3">
                <p className="font-semibold text-slate-900">
                  Scenario C: URL-encoded filenames break lookup
                </p>
                <p className="text-slate-600 mt-1 leading-relaxed">
                  Spaces and special characters arrive encoded (such as{' '}
                  <code className="font-mono">my+report%201.pdf</code>). The handler runs{' '}
                  <code className="font-mono">unquote_plus</code> before validation, DynamoDB
                  writes, and SNS publishing.
                </p>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
