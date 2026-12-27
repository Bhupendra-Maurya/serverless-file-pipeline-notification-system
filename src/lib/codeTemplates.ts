import { PipelineConfig } from '../types/pipeline';
import { getLogGroupName, getTableArn, getTopicArn, normalizePrefix } from './pipeline';

export function buildIamPolicyJson(config: PipelineConfig): string {
  const prefix = normalizePrefix(config.s3PrefixFilter);
  const statements: Record<string, unknown>[] = [];

  if (config.iam.s3GetObject) {
    statements.push({
      Sid: 'ReadUploadedObjects',
      Effect: 'Allow',
      Action: ['s3:GetObject'],
      Resource: `arn:aws:s3:::${config.bucketName}/${prefix}*`,
    });
  }

  if (config.iam.dynamodbPutItem) {
    statements.push({
      Sid: 'WriteFileMetadata',
      Effect: 'Allow',
      Action: ['dynamodb:PutItem'],
      Resource: getTableArn(config),
    });
  }

  if (config.iam.snsPublish) {
    statements.push({
      Sid: 'PublishCompletionAlerts',
      Effect: 'Allow',
      Action: ['sns:Publish'],
      Resource: getTopicArn(config),
    });
  }

  if (config.iam.logsPutLogEvents) {
    statements.push({
      Sid: 'WriteCloudWatchLogs',
      Effect: 'Allow',
      Action: ['logs:CreateLogGroup', 'logs:CreateLogStream', 'logs:PutLogEvents'],
      Resource: `arn:aws:logs:${config.region}:${config.accountId}:log-group:${getLogGroupName(config)}:*`,
    });
  }

  return JSON.stringify(
    {
      Version: '2012-10-17',
      Statement: statements,
    },
    null,
    2
  );
}

export function buildLambdaPythonCode(config: PipelineConfig): string {
  const exts = config.allowedExtensions
    .map((e) => `"${e.toLowerCase()}"`)
    .join(', ');

  return `import json
import os
import mimetypes
from datetime import datetime, timezone
from urllib.parse import unquote_plus
import boto3

s3 = boto3.client("s3")
dynamodb = boto3.resource("dynamodb")
sns = boto3.client("sns")

TABLE_NAME = os.environ.get("TABLE_NAME", "${config.tableName}")
SNS_TOPIC_ARN = os.environ.get("SNS_TOPIC_ARN", "${getTopicArn(config)}")
ALLOWED_EXTS = {${exts}}


def lambda_handler(event, context):
    table = dynamodb.Table(TABLE_NAME)
    for record in event.get("Records", []):
        bucket = record["s3"]["bucket"]["name"]
        raw_key = record["s3"]["object"]["key"]
        file_key = unquote_plus(raw_key)
        size_bytes = int(record["s3"]["object"].get("size", 0))
        _, ext = os.path.splitext(file_key.lower())
        uploaded_at = datetime.now(timezone.utc).isoformat()

        if ext not in ALLOWED_EXTS:
            print(json.dumps({
                "status": "REJECTED",
                "reason": "UNSUPPORTED_EXTENSION",
                "fileKey": file_key,
                "extension": ext,
                "bucketName": bucket,
                "uploadedAt": uploaded_at,
                "requestId": context.aws_request_id,
            }))
            continue

        content_type = mimetypes.guess_type(file_key)[0] or "application/octet-stream"
        item = {
            "fileKey": file_key,
            "bucketName": bucket,
            "contentType": content_type,
            "sizeBytes": size_bytes,
            "uploadedAt": uploaded_at,
            "status": "PROCESSED",
        }
        table.put_item(Item=item)

        sns.publish(
            TopicArn=SNS_TOPIC_ARN,
            Subject=f"File processed: {os.path.basename(file_key)}",
            Message=(
                f"File key: {file_key}\\n"
                f"Bucket: {bucket}\\n"
                f"Size: {size_bytes} bytes\\n"
                f"Timestamp: {uploaded_at}"
            ),
        )

        print(json.dumps({**item, "requestId": context.aws_request_id}))

    return {"statusCode": 200}`;
}
