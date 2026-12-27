import {
  CloudWatchLogEntry,
  DynamoDbItem,
  ExecutionRun,
  ExecutionStepTrace,
  IamPermissions,
  PipelineConfig,
  PipelineOutcome,
  PipelineState,
  ScenarioVerificationRecord,
  SnsNotification,
  TestScenario,
} from '../types/pipeline';

export const DEFAULT_CONFIG: PipelineConfig = {
  region: 'us-east-1',
  accountId: '123456789012',
  bucketName: 'acme-doc-ingestion-prod',
  s3PrefixFilter: 'uploads/',
  blockPublicAccess: true,
  lambdaFunctionName: 'file-processor',
  lambdaMemoryMb: 256,
  lambdaTimeoutSec: 30,
  tableName: 'FileMetadata',
  snsTopicName: 'file-processing-alerts',
  allowedExtensions: ['.pdf', '.csv', '.png', '.jpg', '.jpeg'],
  subscribers: ['ops-team@company.example', 'finance@company.example'],
  iam: {
    s3GetObject: true,
    dynamodbPutItem: true,
    snsPublish: true,
    logsPutLogEvents: true,
  },
  s3EventPermissionEnabled: true,
};

export const TEST_SCENARIOS: TestScenario[] = [
  {
    id: 'valid-pdf',
    title: 'Valid document upload',
    category: 'Happy path',
    fileName: 'invoice.pdf',
    prefix: 'uploads/',
    sizeBytes: 245810,
    contentType: 'application/pdf',
    expectedOutcome: 'PROCESSED',
    expectedResult: 'DynamoDB item created, SNS email sent, PROCESSED log written',
    description: 'Uploads a valid PDF into the monitored uploads/ prefix.',
  },
  {
    id: 'unsupported-ext',
    title: 'Unsupported file type',
    category: 'Validation',
    fileName: 'script.exe',
    prefix: 'uploads/',
    sizeBytes: 84120,
    contentType: 'application/octet-stream',
    expectedOutcome: 'REJECTED',
    expectedResult: 'Skipped cleanly; no DynamoDB item; REJECTED log in CloudWatch',
    description: 'Attempts to ingest a blocked executable extension.',
  },
  {
    id: 'prefix-isolation',
    title: 'Prefix filter isolation',
    category: 'S3 trigger',
    fileName: 'root.pdf',
    prefix: '',
    sizeBytes: 129400,
    contentType: 'application/pdf',
    expectedOutcome: 'NOT_INVOKED',
    expectedResult: 'Lambda is not invoked; zero CloudWatch executions',
    description: 'Uploads a valid PDF outside uploads/ to prove prefix scoping.',
  },
  {
    id: 'iam-denied',
    title: 'IAM permission denial',
    category: 'Security',
    fileName: 'payroll-batch.csv',
    prefix: 'uploads/',
    sizeBytes: 51920,
    contentType: 'text/csv',
    expectedOutcome: 'ERROR',
    expectedResult: 'AccessDeniedException surfaced in CloudWatch Logs',
    description: 'Simulates omitting dynamodb:PutItem from the execution role for this run.',
    overrideIam: { dynamodbPutItem: false },
  },
  {
    id: 'url-encoded-key',
    title: 'URL-encoded filename',
    category: 'Edge case',
    fileName: 'my+report%201.pdf',
    prefix: 'uploads/',
    sizeBytes: 512304,
    contentType: 'application/pdf',
    expectedOutcome: 'PROCESSED',
    expectedResult: 'Key decoded via unquote_plus before saving to DynamoDB and SNS',
    description: 'Tests spaces and plus-encoded characters inside an S3 event key.',
    preserveEncodedKey: true,
  },
];

export const MIME_BY_EXT: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.csv': 'text/csv',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.exe': 'application/octet-stream',
  '.zip': 'application/zip',
  '.txt': 'text/plain',
  '.json': 'application/json',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.svg': 'image/svg+xml',
  '.sh': 'application/x-sh',
};

export function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function generateETag(): string {
  const hex = '0123456789abcdef';
  let out = '';
  for (let i = 0; i < 32; i++) {
    out += hex[Math.floor(Math.random() * 16)];
  }
  return out;
}

export function getExtension(filename: string): string {
  const clean = filename.split('?')[0].split('#')[0];
  const lastDot = clean.lastIndexOf('.');
  if (lastDot <= 0) return '';
  return clean.slice(lastDot).toLowerCase();
}

export function inferContentType(filename: string, provided?: string): string {
  if (provided && provided.trim().length > 0) return provided;
  const ext = getExtension(filename);
  return MIME_BY_EXT[ext] ?? 'application/octet-stream';
}

export function encodeS3Key(key: string): string {
  // Mirrors S3 event URL encoding (spaces become +, special chars percent-encoded, / kept literal)
  return key
    .split('/')
    .map((segment) => encodeURIComponent(segment).replace(/%20/g, '+'))
    .join('/');
}

export function unquotePlus(value: string): string {
  // Mirrors Python urllib.parse.unquote_plus
  const withSpaces = value.replace(/\+/g, ' ');
  try {
    return decodeURIComponent(withSpaces);
  } catch {
    return withSpaces;
  }
}

export function normalizePrefix(prefix: string): string {
  const trimmed = prefix.trim().replace(/^\/+/, '');
  if (!trimmed) return '';
  return trimmed.endsWith('/') ? trimmed : `${trimmed}/`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB'];
  let val = bytes / 1024;
  let unitIndex = 0;
  while (val >= 1024 && unitIndex < units.length - 1) {
    val /= 1024;
    unitIndex++;
  }
  return `${val.toFixed(val < 10 ? 1 : 0)} ${units[unitIndex]}`;
}

export function formatUtcTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toISOString().replace('T', ' ').replace(/\.\d{3}Z$/, ' UTC');
}

export function getTopicArn(config: PipelineConfig): string {
  return `arn:aws:sns:${config.region}:${config.accountId}:${config.snsTopicName}`;
}

export function getTableArn(config: PipelineConfig): string {
  return `arn:aws:dynamodb:${config.region}:${config.accountId}:table/${config.tableName}`;
}

export function getLambdaArn(config: PipelineConfig): string {
  return `arn:aws:lambda:${config.region}:${config.accountId}:function:${config.lambdaFunctionName}`;
}

export function getLogGroupName(config: PipelineConfig): string {
  return `/aws/lambda/${config.lambdaFunctionName}`;
}

function makeLogStreamName(iso: string): string {
  const d = new Date(iso);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  const suffix = Math.random().toString(16).slice(2, 10);
  return `${y}/${m}/${day}/[$LATEST]${suffix}`;
}

export interface SimulateInput {
  fileName: string;
  prefix: string;
  sizeBytes: number;
  contentType?: string;
  preserveEncodedKey?: boolean;
  overrideIam?: Partial<IamPermissions>;
  scenarioId?: string;
  previewDataUrl?: string;
  previewText?: string;
}

export interface SimulationResult {
  run: ExecutionRun;
  dynamoDbItem?: DynamoDbItem;
  snsNotification?: SnsNotification;
  cloudWatchLog?: CloudWatchLogEntry;
  verification?: ScenarioVerificationRecord;
}

export function simulatePipeline(
  input: SimulateInput,
  config: PipelineConfig,
  expectedScenario?: TestScenario
): SimulationResult {
  const now = new Date();
  const startedAt = now.toISOString();
  const runId = `run-${generateUuid().slice(0, 8)}`;
  const requestId = generateUuid();
  const eTag = generateETag();

  const effectiveIam: IamPermissions = {
    ...config.iam,
    ...(input.overrideIam ?? {}),
  };

  const normalizedPrefix = normalizePrefix(input.prefix);
  const cleanFileName = input.fileName.trim().replace(/^\/+/, '') || 'untitled.pdf';
  const rawObjectKey = input.preserveEncodedKey
    ? `${normalizedPrefix}${cleanFileName}`
    : encodeS3Key(`${normalizedPrefix}${cleanFileName}`);
  const decodedKey = unquotePlus(rawObjectKey);
  const ext = getExtension(decodedKey);
  const contentType = inferContentType(decodedKey, input.contentType);
  const normalizedFilter = normalizePrefix(config.s3PrefixFilter);

  const cliCommand = `aws s3 cp "${unquotePlus(cleanFileName)}" s3://${config.bucketName}/${decodedKey}`;

  const s3EventJson: Record<string, unknown> = {
    Records: [
      {
        eventVersion: '2.1',
        eventSource: 'aws:s3',
        awsRegion: config.region,
        eventTime: startedAt,
        eventName: 'ObjectCreated:Put',
        s3: {
          s3SchemaVersion: '1.0',
          configurationId: 'uploads-trigger-rule',
          bucket: {
            name: config.bucketName,
            arn: `arn:aws:s3:::${config.bucketName}`,
          },
          object: {
            key: rawObjectKey,
            size: input.sizeBytes,
            eTag,
          },
        },
      },
    ],
  };

  const steps: ExecutionStepTrace[] = [];

  // Stage 1: S3 PutObject
  const s3Duration = 14 + Math.floor(Math.random() * 18);
  steps.push({
    stage: 's3',
    label: 'Amazon S3 PutObject',
    status: 'success',
    detail: `Stored object s3://${config.bucketName}/${decodedKey} (${formatBytes(input.sizeBytes)}). Block Public Access enforced.`,
    durationMs: s3Duration,
    timestamp: new Date(now.getTime()).toISOString(),
    payload: {
      bucket: config.bucketName,
      rawKey: rawObjectKey,
      sizeBytes: input.sizeBytes,
      eTag,
      eventName: 'ObjectCreated:Put',
    },
  });

  // Stage 2: S3 Event Notification Prefix Filter & Resource Policy check
  const matchesPrefix =
    normalizedFilter === '' || decodedKey.startsWith(normalizedFilter);

  if (!matchesPrefix || !config.s3EventPermissionEnabled) {
    const reason = !matchesPrefix
      ? `Object key "${decodedKey}" does not match configured prefix filter "${normalizedFilter}". Lambda was not invoked.`
      : `S3 bucket lacks lambda:InvokeFunction permission in the function resource-based policy.`;

    steps.push({
      stage: 'filter',
      label: 'S3 Event Notification',
      status: 'warning',
      detail: reason,
      durationMs: 3,
      timestamp: new Date(now.getTime() + s3Duration).toISOString(),
      payload: {
        configuredPrefix: normalizedFilter || '(none)',
        objectKey: decodedKey,
        resourcePolicyAllowed: config.s3EventPermissionEnabled,
        invoked: false,
      },
    });
    steps.push({
      stage: 'lambda',
      label: 'AWS Lambda',
      status: 'skipped',
      detail: 'No invocation triggered.',
      durationMs: 0,
      timestamp: new Date(now.getTime() + s3Duration + 3).toISOString(),
    });
    steps.push({
      stage: 'dynamodb',
      label: 'Amazon DynamoDB',
      status: 'skipped',
      detail: 'Skipped (Lambda did not run).',
      durationMs: 0,
      timestamp: new Date(now.getTime() + s3Duration + 3).toISOString(),
    });
    steps.push({
      stage: 'sns',
      label: 'Amazon SNS',
      status: 'skipped',
      detail: 'Skipped (Lambda did not run).',
      durationMs: 0,
      timestamp: new Date(now.getTime() + s3Duration + 3).toISOString(),
    });
    steps.push({
      stage: 'cloudwatch',
      label: 'CloudWatch Logs',
      status: 'skipped',
      detail: 'Zero invocations recorded in log group.',
      durationMs: 0,
      timestamp: new Date(now.getTime() + s3Duration + 3).toISOString(),
    });

    const outcome: PipelineOutcome = 'NOT_INVOKED';
    const run: ExecutionRun = {
      id: runId,
      requestId: 'not-invoked',
      fileName: unquotePlus(cleanFileName),
      rawS3Key: rawObjectKey,
      decodedKey,
      bucketName: config.bucketName,
      sizeBytes: input.sizeBytes,
      contentType,
      outcome,
      summary: !matchesPrefix
        ? `Ignored by S3 prefix filter (expected "${normalizedFilter}").`
        : 'Blocked by missing S3 invoke resource policy.',
      startedAt,
      totalDurationMs: s3Duration + 3,
      cliCommand,
      s3EventJson,
      steps,
      scenarioId: input.scenarioId,
    };

    const verification: ScenarioVerificationRecord | undefined = expectedScenario
      ? {
          scenarioId: expectedScenario.id,
          passed: outcome === expectedScenario.expectedOutcome,
          observedOutcome: outcome,
          verifiedAt: startedAt,
          runId,
          note: `Observed ${outcome} — zero Lambda invocations logged.`,
        }
      : undefined;

    return { run, verification };
  }

  steps.push({
    stage: 'filter',
    label: 'S3 Event Notification',
    status: 'success',
    detail: `Key matched prefix "${normalizedFilter || '/'}". Invoking ${config.lambdaFunctionName} asynchronously.`,
    durationMs: 6,
    timestamp: new Date(now.getTime() + s3Duration).toISOString(),
    payload: {
      configuredPrefix: normalizedFilter || '(all)',
      objectKey: decodedKey,
      targetArn: getLambdaArn(config),
    },
  });

  const allowedLower = config.allowedExtensions.map((e) => e.toLowerCase());
  const isAllowed = ext !== '' && allowedLower.includes(ext);
  const logGroup = getLogGroupName(config);
  const logStream = makeLogStreamName(startedAt);
  const topicArn = getTopicArn(config);
  const tableArn = getTableArn(config);

  const lambdaBaseMs = 28 + Math.floor(Math.random() * 24);
  const wasDecoded = rawObjectKey !== decodedKey;
  const maxMemoryUsedMb = 62 + Math.floor(Math.random() * 19);

  // Check s3:GetObject IAM permission
  if (!effectiveIam.s3GetObject) {
    const errMsg = `AccessDeniedException: Role is not authorized to perform s3:GetObject on resource arn:aws:s3:::${config.bucketName}/${decodedKey}`;
    steps.push({
      stage: 'lambda',
      label: 'AWS Lambda',
      status: 'error',
      detail: errMsg,
      durationMs: lambdaBaseMs,
      timestamp: new Date(now.getTime() + s3Duration + 6).toISOString(),
      payload: { errorType: 'ClientError', action: 's3:GetObject', denied: true },
    });
    steps.push({
      stage: 'dynamodb',
      label: 'Amazon DynamoDB',
      status: 'skipped',
      detail: 'Aborted before write due to S3 AccessDeniedException.',
      durationMs: 0,
      timestamp: new Date(now.getTime() + s3Duration + 6 + lambdaBaseMs).toISOString(),
    });
    steps.push({
      stage: 'sns',
      label: 'Amazon SNS',
      status: 'skipped',
      detail: 'Aborted before publish due to S3 AccessDeniedException.',
      durationMs: 0,
      timestamp: new Date(now.getTime() + s3Duration + 6 + lambdaBaseMs).toISOString(),
    });

    const cwLog: CloudWatchLogEntry | undefined = effectiveIam.logsPutLogEvents
      ? {
          id: `log-${generateUuid().slice(0, 8)}`,
          timestamp: new Date(now.getTime() + s3Duration + 6 + lambdaBaseMs).toISOString(),
          logGroup,
          logStream,
          requestId,
          level: 'ERROR',
          event: 'ERROR',
          message: errMsg,
          payload: {
            status: 'ERROR',
            errorType: 'AccessDeniedException',
            deniedAction: 's3:GetObject',
            resource: `arn:aws:s3:::${config.bucketName}/${decodedKey}`,
            bucketName: config.bucketName,
            fileKey: decodedKey,
            requestId,
          },
          metrics: {
            durationMs: lambdaBaseMs,
            billedDurationMs: Math.ceil(lambdaBaseMs / 1) || 1,
            memorySizeMb: config.lambdaMemoryMb,
            maxMemoryUsedMb,
          },
        }
      : undefined;

    steps.push({
      stage: 'cloudwatch',
      label: 'CloudWatch Logs',
      status: cwLog ? 'success' : 'error',
      detail: cwLog
        ? 'Logged ERROR trace (s3:GetObject AccessDeniedException).'
        : 'Failed to emit log: logs:PutLogEvents denied by IAM policy.',
      durationMs: 5,
      timestamp: new Date(now.getTime() + s3Duration + 11 + lambdaBaseMs).toISOString(),
    });

    const run: ExecutionRun = {
      id: runId,
      requestId,
      fileName: unquotePlus(cleanFileName),
      rawS3Key: rawObjectKey,
      decodedKey,
      bucketName: config.bucketName,
      sizeBytes: input.sizeBytes,
      contentType,
      outcome: 'ERROR',
      summary: 'AccessDeniedException on s3:GetObject surfaced in CloudWatch.',
      startedAt,
      totalDurationMs: s3Duration + 11 + lambdaBaseMs,
      cliCommand,
      s3EventJson,
      steps,
      scenarioId: input.scenarioId,
      cloudWatchLogId: cwLog?.id,
    };

    const verification = expectedScenario
      ? {
          scenarioId: expectedScenario.id,
          passed: run.outcome === expectedScenario.expectedOutcome,
          observedOutcome: run.outcome,
          verifiedAt: startedAt,
          runId,
          note: `Observed ${run.outcome} — s3:GetObject denied.`,
        }
      : undefined;

    return { run, cloudWatchLog: cwLog, verification };
  }

  // Extension validation
  if (!isAllowed) {
    const extLabel = ext || '(no extension)';
    const rejectMsg = `Extension "${extLabel}" is not in ALLOWED_EXTS (${allowedLower.join(', ')}). Skipping write and notification.`;
    steps.push({
      stage: 'lambda',
      label: 'AWS Lambda',
      status: 'warning',
      detail: wasDecoded
        ? `Decoded "${rawObjectKey}" -> "${decodedKey}". ${rejectMsg}`
        : rejectMsg,
      durationMs: lambdaBaseMs,
      timestamp: new Date(now.getTime() + s3Duration + 6).toISOString(),
      payload: {
        rawKey: rawObjectKey,
        decodedKey,
        extension: extLabel,
        allowedExtensions: allowedLower,
        decision: 'REJECTED',
      },
    });
    steps.push({
      stage: 'dynamodb',
      label: 'Amazon DynamoDB',
      status: 'skipped',
      detail: 'Table untouched — invalid file type rejected.',
      durationMs: 0,
      timestamp: new Date(now.getTime() + s3Duration + 6 + lambdaBaseMs).toISOString(),
    });
    steps.push({
      stage: 'sns',
      label: 'Amazon SNS',
      status: 'skipped',
      detail: 'No completion email sent for rejected file.',
      durationMs: 0,
      timestamp: new Date(now.getTime() + s3Duration + 6 + lambdaBaseMs).toISOString(),
    });

    const cwLog: CloudWatchLogEntry | undefined = effectiveIam.logsPutLogEvents
      ? {
          id: `log-${generateUuid().slice(0, 8)}`,
          timestamp: new Date(now.getTime() + s3Duration + 6 + lambdaBaseMs).toISOString(),
          logGroup,
          logStream,
          requestId,
          level: 'WARN',
          event: 'REJECTED',
          message: `Skipped unsupported file extension "${extLabel}" for ${decodedKey}`,
          payload: {
            status: 'REJECTED',
            reason: 'UNSUPPORTED_EXTENSION',
            fileKey: decodedKey,
            rawS3Key: rawObjectKey,
            extension: extLabel,
            allowedExtensions: allowedLower,
            bucketName: config.bucketName,
            sizeBytes: input.sizeBytes,
            uploadedAt: startedAt,
            requestId,
          },
          metrics: {
            durationMs: lambdaBaseMs,
            billedDurationMs: lambdaBaseMs,
            memorySizeMb: config.lambdaMemoryMb,
            maxMemoryUsedMb: maxMemoryUsedMb - 8,
          },
        }
      : undefined;

    steps.push({
      stage: 'cloudwatch',
      label: 'CloudWatch Logs',
      status: cwLog ? 'warning' : 'error',
      detail: cwLog
        ? `Wrote REJECTED structured JSON entry to ${logGroup}.`
        : 'Cannot write log: logs:PutLogEvents permission missing.',
      durationMs: 4,
      timestamp: new Date(now.getTime() + s3Duration + 10 + lambdaBaseMs).toISOString(),
    });

    const run: ExecutionRun = {
      id: runId,
      requestId,
      fileName: unquotePlus(cleanFileName),
      rawS3Key: rawObjectKey,
      decodedKey,
      bucketName: config.bucketName,
      sizeBytes: input.sizeBytes,
      contentType,
      outcome: 'REJECTED',
      summary: `Rejected unsupported file type (${extLabel}). No DynamoDB item or email sent.`,
      startedAt,
      totalDurationMs: s3Duration + 10 + lambdaBaseMs,
      cliCommand,
      s3EventJson,
      steps,
      scenarioId: input.scenarioId,
      cloudWatchLogId: cwLog?.id,
    };

    const verification = expectedScenario
      ? {
          scenarioId: expectedScenario.id,
          passed: run.outcome === expectedScenario.expectedOutcome,
          observedOutcome: run.outcome,
          verifiedAt: startedAt,
          runId,
          note: `REJECTED logged for ${extLabel}; table untouched.`,
        }
      : undefined;

    return { run, cloudWatchLog: cwLog, verification };
  }

  // Valid extension — Lambda accepted
  steps.push({
    stage: 'lambda',
    label: 'AWS Lambda',
    status: 'success',
    detail: wasDecoded
      ? `unquote_plus decoded "${rawObjectKey}" -> "${decodedKey}". Extension "${ext}" validated.`
      : `Extension "${ext}" validated against ALLOWED_EXTS. Extracted metadata.`,
    durationMs: lambdaBaseMs,
    timestamp: new Date(now.getTime() + s3Duration + 6).toISOString(),
    payload: {
      rawKey: rawObjectKey,
      decodedKey,
      extension: ext,
      contentType,
      sizeBytes: input.sizeBytes,
      decodedChanged: wasDecoded,
    },
  });

  // DynamoDB put_item check
  if (!effectiveIam.dynamodbPutItem) {
    const errMsg = `AccessDeniedException: User: arn:aws:sts::${config.accountId}:assumed-role/${config.lambdaFunctionName}-role is not authorized to perform: dynamodb:PutItem on resource: ${tableArn}`;
    steps.push({
      stage: 'dynamodb',
      label: 'Amazon DynamoDB',
      status: 'error',
      detail: errMsg,
      durationMs: 11,
      timestamp: new Date(now.getTime() + s3Duration + 6 + lambdaBaseMs).toISOString(),
      payload: {
        errorType: 'AccessDeniedException',
        deniedAction: 'dynamodb:PutItem',
        resource: tableArn,
      },
    });
    steps.push({
      stage: 'sns',
      label: 'Amazon SNS',
      status: 'skipped',
      detail: 'Skipped because DynamoDB PutItem failed.',
      durationMs: 0,
      timestamp: new Date(now.getTime() + s3Duration + 17 + lambdaBaseMs).toISOString(),
    });

    const cwLog: CloudWatchLogEntry | undefined = effectiveIam.logsPutLogEvents
      ? {
          id: `log-${generateUuid().slice(0, 8)}`,
          timestamp: new Date(now.getTime() + s3Duration + 17 + lambdaBaseMs).toISOString(),
          logGroup,
          logStream,
          requestId,
          level: 'ERROR',
          event: 'ERROR',
          message: errMsg,
          payload: {
            status: 'ERROR',
            errorType: 'AccessDeniedException',
            deniedAction: 'dynamodb:PutItem',
            resource: tableArn,
            tableName: config.tableName,
            fileKey: decodedKey,
            bucketName: config.bucketName,
            requestId,
          },
          metrics: {
            durationMs: lambdaBaseMs + 11,
            billedDurationMs: lambdaBaseMs + 11,
            memorySizeMb: config.lambdaMemoryMb,
            maxMemoryUsedMb,
          },
        }
      : undefined;

    steps.push({
      stage: 'cloudwatch',
      label: 'CloudWatch Logs',
      status: cwLog ? 'success' : 'error',
      detail: cwLog
        ? 'Surfaced dynamodb:PutItem AccessDeniedException in CloudWatch Logs.'
        : 'Cannot write log: logs:PutLogEvents denied.',
      durationMs: 5,
      timestamp: new Date(now.getTime() + s3Duration + 22 + lambdaBaseMs).toISOString(),
    });

    const run: ExecutionRun = {
      id: runId,
      requestId,
      fileName: unquotePlus(cleanFileName),
      rawS3Key: rawObjectKey,
      decodedKey,
      bucketName: config.bucketName,
      sizeBytes: input.sizeBytes,
      contentType,
      outcome: 'ERROR',
      summary: 'AccessDeniedException on dynamodb:PutItem logged to CloudWatch.',
      startedAt,
      totalDurationMs: s3Duration + 22 + lambdaBaseMs,
      cliCommand,
      s3EventJson,
      steps,
      scenarioId: input.scenarioId,
      cloudWatchLogId: cwLog?.id,
    };

    const verification = expectedScenario
      ? {
          scenarioId: expectedScenario.id,
          passed: run.outcome === expectedScenario.expectedOutcome,
          observedOutcome: run.outcome,
          verifiedAt: startedAt,
          runId,
          note: 'AccessDeniedException captured on dynamodb:PutItem.',
        }
      : undefined;

    return { run, cloudWatchLog: cwLog, verification };
  }

  // DynamoDB Write succeeded
  const ddbMs = 16 + Math.floor(Math.random() * 14);
  const dynamoDbItem: DynamoDbItem = {
    id: `ddb-${generateUuid().slice(0, 8)}`,
    fileKey: decodedKey,
    rawS3Key: rawObjectKey,
    bucketName: config.bucketName,
    contentType,
    extension: ext,
    sizeBytes: input.sizeBytes,
    uploadedAt: startedAt,
    status: 'PROCESSED',
    requestId,
    eTag,
    previewDataUrl: input.previewDataUrl,
    previewText: input.previewText,
  };

  steps.push({
    stage: 'dynamodb',
    label: 'Amazon DynamoDB',
    status: 'success',
    detail: `PutItem succeeded in table "${config.tableName}" for key "${decodedKey}".`,
    durationMs: ddbMs,
    timestamp: new Date(now.getTime() + s3Duration + 6 + lambdaBaseMs).toISOString(),
    payload: {
      tableName: config.tableName,
      item: {
        fileKey: dynamoDbItem.fileKey,
        bucketName: dynamoDbItem.bucketName,
        contentType: dynamoDbItem.contentType,
        sizeBytes: dynamoDbItem.sizeBytes,
        uploadedAt: dynamoDbItem.uploadedAt,
        status: dynamoDbItem.status,
      },
    },
  });

  // SNS publish check
  if (!effectiveIam.snsPublish) {
    const errMsg = `AccessDeniedException: Role is not authorized to perform: sns:Publish on resource: ${topicArn}`;
    steps.push({
      stage: 'sns',
      label: 'Amazon SNS',
      status: 'error',
      detail: errMsg,
      durationMs: 12,
      timestamp: new Date(now.getTime() + s3Duration + 6 + lambdaBaseMs + ddbMs).toISOString(),
      payload: {
        errorType: 'AccessDeniedException',
        deniedAction: 'sns:Publish',
        resource: topicArn,
      },
    });

    const cwLog: CloudWatchLogEntry | undefined = effectiveIam.logsPutLogEvents
      ? {
          id: `log-${generateUuid().slice(0, 8)}`,
          timestamp: new Date(now.getTime() + s3Duration + 18 + lambdaBaseMs + ddbMs).toISOString(),
          logGroup,
          logStream,
          requestId,
          level: 'ERROR',
          event: 'ERROR',
          message: errMsg,
          payload: {
            status: 'ERROR',
            errorType: 'AccessDeniedException',
            deniedAction: 'sns:Publish',
            resource: topicArn,
            fileKey: decodedKey,
            dynamoDbPersisted: true,
            requestId,
          },
          metrics: {
            durationMs: lambdaBaseMs + ddbMs + 12,
            billedDurationMs: lambdaBaseMs + ddbMs + 12,
            memorySizeMb: config.lambdaMemoryMb,
            maxMemoryUsedMb,
          },
        }
      : undefined;

    steps.push({
      stage: 'cloudwatch',
      label: 'CloudWatch Logs',
      status: cwLog ? 'success' : 'error',
      detail: cwLog
        ? 'Logged sns:Publish AccessDeniedException (DynamoDB write completed).'
        : 'Cannot write log: logs:PutLogEvents denied.',
      durationMs: 5,
      timestamp: new Date(now.getTime() + s3Duration + 23 + lambdaBaseMs + ddbMs).toISOString(),
    });

    const run: ExecutionRun = {
      id: runId,
      requestId,
      fileName: unquotePlus(cleanFileName),
      rawS3Key: rawObjectKey,
      decodedKey,
      bucketName: config.bucketName,
      sizeBytes: input.sizeBytes,
      contentType,
      outcome: 'ERROR',
      summary: 'Metadata saved, but sns:Publish failed with AccessDeniedException.',
      startedAt,
      totalDurationMs: s3Duration + 23 + lambdaBaseMs + ddbMs,
      cliCommand,
      s3EventJson,
      steps,
      scenarioId: input.scenarioId,
      dynamoDbItemId: dynamoDbItem.id,
      cloudWatchLogId: cwLog?.id,
    };

    return { run, dynamoDbItem, cloudWatchLog: cwLog };
  }

  // SNS Publish succeeded
  const snsMs = 24 + Math.floor(Math.random() * 20);
  const messageId = generateUuid();
  const subject = `File processed: ${decodedKey.split('/').pop() || decodedKey}`;
  const body = [
    `A new document has been validated and recorded in ${config.tableName}.`,
    ``,
    `File key:    ${decodedKey}`,
    `Bucket:      ${config.bucketName}`,
    `Size:        ${input.sizeBytes.toLocaleString()} bytes (${formatBytes(input.sizeBytes)})`,
    `ContentType: ${contentType}`,
    `Timestamp:   ${formatUtcTimestamp(startedAt)}`,
    `Status:      PROCESSED`,
    `Request ID:  ${requestId}`,
  ].join('\n');

  const snsNotification: SnsNotification = {
    id: `sns-${generateUuid().slice(0, 8)}`,
    messageId,
    topicArn,
    subject,
    body,
    recipients: [...config.subscribers],
    sentAt: new Date(now.getTime() + s3Duration + 6 + lambdaBaseMs + ddbMs + snsMs).toISOString(),
    fileKey: decodedKey,
    bucketName: config.bucketName,
    sizeBytes: input.sizeBytes,
    requestId,
  };

  steps.push({
    stage: 'sns',
    label: 'Amazon SNS',
    status: 'success',
    detail:
      config.subscribers.length > 0
        ? `Published message to ${config.snsTopicName} (${config.subscribers.length} subscriber${config.subscribers.length === 1 ? '' : 's'}).`
        : `Published message to ${config.snsTopicName} (0 email subscribers configured).`,
    durationMs: snsMs,
    timestamp: snsNotification.sentAt,
    payload: {
      topicArn,
      messageId,
      subject,
      subscribers: config.subscribers,
    },
  });

  const totalLambdaDuration = lambdaBaseMs + ddbMs + snsMs;
  const cwLog: CloudWatchLogEntry | undefined = effectiveIam.logsPutLogEvents
    ? {
        id: `log-${generateUuid().slice(0, 8)}`,
        timestamp: new Date(now.getTime() + s3Duration + 6 + totalLambdaDuration + 4).toISOString(),
        logGroup,
        logStream,
        requestId,
        level: 'INFO',
        event: 'PROCESSED',
        message: `Processed ${decodedKey} (${input.sizeBytes} bytes) -> DynamoDB & SNS`,
        payload: {
          status: 'PROCESSED',
          fileKey: decodedKey,
          rawS3Key: rawObjectKey,
          bucketName: config.bucketName,
          contentType,
          sizeBytes: input.sizeBytes,
          uploadedAt: startedAt,
          tableName: config.tableName,
          snsMessageId: messageId,
          requestId,
        },
        metrics: {
          durationMs: totalLambdaDuration,
          billedDurationMs: totalLambdaDuration,
          memorySizeMb: config.lambdaMemoryMb,
          maxMemoryUsedMb,
        },
      }
    : undefined;

  steps.push({
    stage: 'cloudwatch',
    label: 'CloudWatch Logs',
    status: cwLog ? 'success' : 'error',
    detail: cwLog
      ? `Wrote PROCESSED JSON entry (${totalLambdaDuration} ms, ${maxMemoryUsedMb} MB used).`
      : 'Cannot write log: logs:PutLogEvents denied by IAM role.',
    durationMs: 4,
    timestamp: new Date(now.getTime() + s3Duration + 10 + totalLambdaDuration).toISOString(),
  });

  const run: ExecutionRun = {
    id: runId,
    requestId,
    fileName: unquotePlus(cleanFileName),
    rawS3Key: rawObjectKey,
    decodedKey,
    bucketName: config.bucketName,
    sizeBytes: input.sizeBytes,
    contentType,
    outcome: 'PROCESSED',
    summary: wasDecoded
      ? `Decoded key, stored in ${config.tableName}, notified ${config.subscribers.length} subscriber(s).`
      : `Validated, stored in ${config.tableName}, notified ${config.subscribers.length} subscriber(s).`,
    startedAt,
    totalDurationMs: s3Duration + 10 + totalLambdaDuration,
    cliCommand,
    s3EventJson,
    steps,
    scenarioId: input.scenarioId,
    dynamoDbItemId: dynamoDbItem.id,
    snsNotificationId: snsNotification.id,
    cloudWatchLogId: cwLog?.id,
  };

  const verification = expectedScenario
    ? {
        scenarioId: expectedScenario.id,
        passed: run.outcome === expectedScenario.expectedOutcome,
        observedOutcome: run.outcome,
        verifiedAt: startedAt,
        runId,
        note: wasDecoded
          ? `Decoded to "${decodedKey}" and saved to ${config.tableName}.`
          : `Item stored in ${config.tableName} (${formatBytes(input.sizeBytes)}).`,
      }
    : undefined;

  return { run, dynamoDbItem, snsNotification, cloudWatchLog: cwLog, verification };
}

export function createSeedState(): PipelineState {
  const config = { ...DEFAULT_CONFIG, iam: { ...DEFAULT_CONFIG.iam } };

  const baseTime = Date.now();
  const makeBackdated = (
    input: SimulateInput,
    minutesAgo: number
  ): SimulationResult => {
    const res = simulatePipeline(input, config);
    const ts = new Date(baseTime - minutesAgo * 60_000).toISOString();
    res.run.startedAt = ts;
    if (res.dynamoDbItem) res.dynamoDbItem.uploadedAt = ts;
    if (res.snsNotification) res.snsNotification.sentAt = ts;
    if (res.cloudWatchLog) res.cloudWatchLog.timestamp = ts;
    res.run.steps = res.run.steps.map((s) => ({ ...s, timestamp: ts }));
    return res;
  };

  const r1 = makeBackdated(
    {
      fileName: 'Q4-invoice-2048.pdf',
      prefix: 'uploads/',
      sizeBytes: 318420,
      contentType: 'application/pdf',
    },
    42
  );
  const r2 = makeBackdated(
    {
      fileName: 'daily-orders-export.csv',
      prefix: 'uploads/',
      sizeBytes: 64192,
      contentType: 'text/csv',
    },
    18
  );
  const r3 = makeBackdated(
    {
      fileName: 'receipt-scan.png',
      prefix: 'uploads/',
      sizeBytes: 842110,
      contentType: 'image/png',
    },
    7
  );

  return {
    config,
    dynamoDbItems: [r3.dynamoDbItem!, r2.dynamoDbItem!, r1.dynamoDbItem!],
    snsNotifications: [r3.snsNotification!, r2.snsNotification!, r1.snsNotification!],
    cloudWatchLogs: [r3.cloudWatchLog!, r2.cloudWatchLog!, r1.cloudWatchLog!],
    runs: [r3.run, r2.run, r1.run],
    verifications: {},
  };
}

export function createEmptyState(config: PipelineConfig): PipelineState {
  return {
    config,
    dynamoDbItems: [],
    snsNotifications: [],
    cloudWatchLogs: [],
    runs: [],
    verifications: {},
  };
}

export const STORAGE_KEY = 'serverless-file-pipeline-state-v1';

export function loadPersistedState(): PipelineState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createSeedState();
    const parsed = JSON.parse(raw) as Partial<PipelineState>;
    if (!parsed || !parsed.config) return createSeedState();
    return {
      config: {
        ...DEFAULT_CONFIG,
        ...parsed.config,
        iam: {
          ...DEFAULT_CONFIG.iam,
          ...(parsed.config.iam ?? {}),
        },
      },
      dynamoDbItems: Array.isArray(parsed.dynamoDbItems) ? parsed.dynamoDbItems : [],
      snsNotifications: Array.isArray(parsed.snsNotifications) ? parsed.snsNotifications : [],
      cloudWatchLogs: Array.isArray(parsed.cloudWatchLogs) ? parsed.cloudWatchLogs : [],
      runs: Array.isArray(parsed.runs) ? parsed.runs : [],
      verifications: parsed.verifications ?? {},
    };
  } catch {
    return createSeedState();
  }
}

export function persistState(state: PipelineState): void {
  try {
    // Strip large inline image data URLs before persisting so localStorage stays lightweight
    const lightweight: PipelineState = {
      ...state,
      dynamoDbItems: state.dynamoDbItems.map((item) => ({
        ...item,
        previewDataUrl: undefined,
      })),
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(lightweight));
  } catch {
    // Ignore quota errors gracefully
  }
}
