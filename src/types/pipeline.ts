export type PipelineOutcome = 'PROCESSED' | 'REJECTED' | 'ERROR' | 'NOT_INVOKED';

export interface IamPermissions {
  s3GetObject: boolean;
  dynamodbPutItem: boolean;
  snsPublish: boolean;
  logsPutLogEvents: boolean;
}

export interface PipelineConfig {
  region: string;
  accountId: string;
  bucketName: string;
  s3PrefixFilter: string;
  blockPublicAccess: boolean;
  lambdaFunctionName: string;
  lambdaMemoryMb: number;
  lambdaTimeoutSec: number;
  tableName: string;
  snsTopicName: string;
  allowedExtensions: string[];
  subscribers: string[];
  iam: IamPermissions;
  s3EventPermissionEnabled: boolean;
}

export interface DynamoDbItem {
  id: string;
  fileKey: string;
  rawS3Key: string;
  bucketName: string;
  contentType: string;
  extension: string;
  sizeBytes: number;
  uploadedAt: string;
  status: 'PROCESSED';
  requestId: string;
  eTag: string;
  previewDataUrl?: string;
  previewText?: string;
}

export interface SnsNotification {
  id: string;
  messageId: string;
  topicArn: string;
  subject: string;
  body: string;
  recipients: string[];
  sentAt: string;
  fileKey: string;
  bucketName: string;
  sizeBytes: number;
  requestId: string;
}

export interface CloudWatchLogEntry {
  id: string;
  timestamp: string;
  logGroup: string;
  logStream: string;
  requestId: string;
  level: 'INFO' | 'WARN' | 'ERROR';
  event: PipelineOutcome;
  message: string;
  payload: Record<string, unknown>;
  metrics?: {
    durationMs: number;
    billedDurationMs: number;
    memorySizeMb: number;
    maxMemoryUsedMb: number;
    initDurationMs?: number;
  };
}

export type StageKey = 's3' | 'filter' | 'lambda' | 'dynamodb' | 'sns' | 'cloudwatch';

export type StageStatus = 'idle' | 'running' | 'success' | 'warning' | 'error' | 'skipped';

export interface ExecutionStepTrace {
  stage: StageKey;
  label: string;
  status: StageStatus;
  detail: string;
  durationMs: number;
  timestamp: string;
  payload?: Record<string, unknown>;
}

export interface ExecutionRun {
  id: string;
  requestId: string;
  fileName: string;
  rawS3Key: string;
  decodedKey: string;
  bucketName: string;
  sizeBytes: number;
  contentType: string;
  outcome: PipelineOutcome;
  summary: string;
  startedAt: string;
  totalDurationMs: number;
  cliCommand: string;
  s3EventJson: Record<string, unknown>;
  steps: ExecutionStepTrace[];
  scenarioId?: string;
  dynamoDbItemId?: string;
  snsNotificationId?: string;
  cloudWatchLogId?: string;
}

export interface TestScenario {
  id: string;
  title: string;
  category: string;
  fileName: string;
  prefix: string;
  sizeBytes: number;
  contentType: string;
  expectedOutcome: PipelineOutcome;
  expectedResult: string;
  description: string;
  preserveEncodedKey?: boolean;
  overrideIam?: Partial<IamPermissions>;
}

export interface ScenarioVerificationRecord {
  scenarioId: string;
  passed: boolean;
  observedOutcome: PipelineOutcome;
  verifiedAt: string;
  runId: string;
  note: string;
}

export interface PipelineState {
  config: PipelineConfig;
  dynamoDbItems: DynamoDbItem[];
  snsNotifications: SnsNotification[];
  cloudWatchLogs: CloudWatchLogEntry[];
  runs: ExecutionRun[];
  verifications: Record<string, ScenarioVerificationRecord>;
}

export type NavSection =
  | 'workbench'
  | 'dynamodb'
  | 'sns'
  | 'cloudwatch'
  | 'iam'
  | 'matrix';
