# Serverless File Processing & Notification System

An event-driven AWS pipeline that reacts automatically when documents are uploaded to Amazon S3, validates the file type with AWS Lambda, stores structured metadata in DynamoDB, sends completion alerts via SNS, and captures execution logs in CloudWatch.

**Services:** `S3` · `Lambda` · `DynamoDB` · `SNS` · `IAM` · `CloudWatch` · `Python`

---

## 1. Problem Statement

A small business receives hundreds of PDFs, CSVs, and images every day. Staff manually check folders, record file names and upload details in spreadsheets, and email teammates when new documents arrive. This wastes time, introduces tracking mistakes, and provides no reliable audit trail when a file is missed or corrupted.

## 2. Business Requirements

- **Automatic processing:** Trigger processing immediately when a file is uploaded — no manual folder checks or cron polling.
- **Input validation:** Accept only approved file extensions (`.pdf`, `.csv`, `.png`, `.jpg`, `.jpeg`) and reject unsupported files safely.
- **Searchable record keeping:** Save structured metadata (`fileKey`, `bucketName`, `contentType`, `sizeBytes`, `uploadedAt`, `status`) in a durable database.
- **Stakeholder notifications:** Send a clear notification message when a valid document finishes processing.
- **Auditability & troubleshooting:** Record every processed item, validation skip, and error in centralized logs.
- **Least-privilege security:** Grant the Lambda function only the exact actions and resource ARNs it needs.
- **No idle infrastructure:** Run strictly on demand with zero servers to patch or keep running between uploads.

## 3. Architecture Diagram
![Architecture Diagram](/Public/architecture-diagram.png)


### AWS Services & Purpose

| Service | Purpose |
|---|---|
| **Amazon S3** | Stores uploaded documents privately (Block Public Access ON) and emits `s3:ObjectCreated:*` events filtered to the `uploads/` prefix. |
| **AWS Lambda (Python)** | Runs on demand when S3 fires an event; validates extension, parses metadata, writes to DynamoDB, publishes to SNS, and logs output. |
| **AWS IAM (Execution Role)** | Grants Lambda scoped permission to read `uploads/*`, call `dynamodb:PutItem`, call `sns:Publish`, and write CloudWatch logs. |
| **Amazon DynamoDB** | On-demand NoSQL table storing one metadata item per processed file for fast lookup by `fileKey`. |
| **Amazon SNS** | Decouples alerting from compute and delivers completion email notifications to subscribers. |
| **Amazon CloudWatch Logs** | Captures structured JSON execution logs, skipped files, and exception traces for debugging. |

## 4. Architecture Flow

1. **Upload:** A user uploads a document into `s3://<bucket>/uploads/<filename>`.
2. **Event notification:** S3 detects the new object matching the `uploads/` prefix filter and asynchronously invokes **AWS Lambda** with the event JSON (`bucket`, `key`, `size`).
3. **Validation:** Lambda decodes the object key (handling URL-encoded spaces/characters) and checks its lowercase file extension against `ALLOWED_EXTS`.
   - If **invalid**, Lambda writes a structured `REJECTED` JSON log entry to **CloudWatch** and exits without writing to DynamoDB.
4. **Metadata persistence:** If **valid**, Lambda builds the metadata item and executes `put_item` against **DynamoDB** (`FileMetadata` table).
5. **Notification:** Lambda publishes a concise summary (file key, byte size, bucket, UTC timestamp) to the **Amazon SNS** topic, which emails subscribers.
6. **Observability:** Lambda logs the final `PROCESSED` JSON record and invocation metrics (duration, errors, memory) to **CloudWatch**.

## 5. Implementation

### 5.1 DynamoDB Table Schema (`FileMetadata`)

- **Partition Key:** `fileKey` (`String`)
- **Billing Mode:** `PAY_PER_REQUEST` (On-Demand)

```json
{
  "fileKey": "uploads/invoice-204.pdf",
  "bucketName": "doc-processor-uploads-demo",
  "contentType": ".pdf",
  "sizeBytes": 48210,
  "uploadedAt": "2026-12-22T09:15:00+00:00",
  "status": "PROCESSED"
}
```

### 5.2 Lambda Function (`scripts/lambda_function.py`)

```python
import json
import os
from datetime import datetime, timezone
from urllib.parse import unquote_plus
import boto3

dynamodb = boto3.resource("dynamodb")
sns = boto3.client("sns")

TABLE_NAME = os.environ["TABLE_NAME"]
SNS_TOPIC_ARN = os.environ["SNS_TOPIC_ARN"]
ALLOWED_EXTS = {".pdf", ".csv", ".png", ".jpg", ".jpeg"}


def lambda_handler(event, context):
    table = dynamodb.Table(TABLE_NAME)
    processed = 0
    rejected = 0

    for record in event.get("Records", []):
        bucket = record["s3"]["bucket"]["name"]
        key = unquote_plus(record["s3"]["object"]["key"])
        size = int(record["s3"]["object"].get("size", 0))
        ext = os.path.splitext(key)[1].lower()
        now = datetime.now(timezone.utc).isoformat()

        if ext not in ALLOWED_EXTS:
            rejected += 1
            print(json.dumps({
                "event": "REJECTED",
                "fileKey": key,
                "reason": f"Unsupported extension '{ext or 'none'}'"
            }))
            continue

        item = {
            "fileKey": key,
            "bucketName": bucket,
            "contentType": ext,
            "sizeBytes": size,
            "uploadedAt": now,
            "status": "PROCESSED",
        }
        table.put_item(Item=item)

        sns.publish(
            TopicArn=SNS_TOPIC_ARN,
            Subject="Document Processed",
            Message=f"File: {key}\nSize: {size} bytes\nBucket: {bucket}\nTime: {now}",
        )

        processed += 1
        print(json.dumps({"event": "PROCESSED", "item": item}))

    return {
        "statusCode": 200,
        "processed": processed,
        "rejected": rejected,
    }
```

### 5.3 Least-Privilege IAM Policy (`iam/lambda-policy.json`)

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": ["s3:GetObject"],
      "Resource": "arn:aws:s3:::YOUR-UPLOAD-BUCKET/uploads/*"
    },
    {
      "Effect": "Allow",
      "Action": ["dynamodb:PutItem"],
      "Resource": "arn:aws:dynamodb:REGION:ACCOUNT_ID:table/FileMetadata"
    },
    {
      "Effect": "Allow",
      "Action": ["sns:Publish"],
      "Resource": "arn:aws:sns:REGION:ACCOUNT_ID:file-events"
    },
    {
      "Effect": "Allow",
      "Action": [
        "logs:CreateLogGroup",
        "logs:CreateLogStream",
        "logs:PutLogEvents"
      ],
      "Resource": "arn:aws:logs:REGION:ACCOUNT_ID:log-group:/aws/lambda/file-processor:*"
    }
  ]
}
```

### 5.4 Deployment Steps

```bash
# 1. Create S3 bucket (with Block Public Access enabled)
aws s3api create-bucket --bucket YOUR-UPLOAD-BUCKET --region us-east-1
aws s3api put-public-access-block --bucket YOUR-UPLOAD-BUCKET \
  --public-access-block-configuration \
  "BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true"

# 2. Create DynamoDB table
aws dynamodb create-table \
  --table-name FileMetadata \
  --attribute-definitions AttributeName=fileKey,AttributeType=S \
  --key-schema AttributeName=fileKey,KeyType=HASH \
  --billing-mode PAY_PER_REQUEST

# 3. Create SNS topic and subscribe email (confirm link in inbox)
TOPIC_ARN=$(aws sns create-topic --name file-events --query TopicArn --output text)
aws sns subscribe --topic-arn "$TOPIC_ARN" --protocol email --notification-endpoint you@example.com

# 4. Package and create Lambda function (after creating role with iam/lambda-policy.json)
zip function.zip scripts/lambda_function.py
aws lambda create-function \
  --function-name file-processor \
  --runtime python3.12 \
  --role arn:aws:iam::ACCOUNT_ID:role/file-processor-role \
  --handler lambda_function.lambda_handler \
  --zip-file fileb://function.zip \
  --environment "Variables={TABLE_NAME=FileMetadata,SNS_TOPIC_ARN=$TOPIC_ARN}"

# 5. Grant S3 permission to invoke Lambda and configure uploads/ prefix event notification
aws lambda add-permission \
  --function-name file-processor \
  --statement-id s3-invoke \
  --action lambda:InvokeFunction \
  --principal s3.amazonaws.com \
  --source-arn arn:aws:s3:::YOUR-UPLOAD-BUCKET
```

Configure the S3 Event Notification on `YOUR-UPLOAD-BUCKET` for event type `All object create events` with prefix filter `uploads/` targeting `file-processor`.

### 5.5 Cleanup

```bash
aws s3 rm s3://YOUR-UPLOAD-BUCKET --recursive
aws s3api delete-bucket --bucket YOUR-UPLOAD-BUCKET
aws lambda delete-function --function-name file-processor
aws dynamodb delete-table --table-name FileMetadata
aws sns delete-topic --topic-arn "$TOPIC_ARN"
aws logs delete-log-group --log-group-name /aws/lambda/file-processor
```

## 6. Testing

| Scenario | Command / Action | Expected Result | Observed / Verification |
|---|---|---|---|
| **Valid document upload** | `aws s3 cp invoice.pdf s3://YOUR-UPLOAD-BUCKET/uploads/invoice.pdf` | DynamoDB item created, SNS email received, `PROCESSED` log written | Confirmed item in `FileMetadata` with exact size and UTC timestamp. |
| **Unsupported file type** | `aws s3 cp script.exe s3://YOUR-UPLOAD-BUCKET/uploads/script.exe` | Skipped cleanly; no DynamoDB item; `REJECTED` log in CloudWatch | Confirmed `REJECTED` JSON entry logged and table untouched. |
| **Prefix filter isolation** | `aws s3 cp root.pdf s3://YOUR-UPLOAD-BUCKET/root.pdf` | Lambda is not invoked | Verified zero invocations in CloudWatch when uploaded outside `uploads/`. |
| **IAM permission denial** | Temporarily omit `dynamodb:PutItem` from role policy | `AccessDeniedException` surfaced in CloudWatch Logs | Restored scoped `dynamodb:PutItem` policy on exact table ARN and re-tested cleanly. |

### Failure Scenarios & Troubleshooting

#### Scenario A: File upload never triggers Lambda
1. Confirm the key starts with `uploads/` (matches the S3 Event Notification prefix).
2. Verify S3 invoke permission exists under Lambda → **Configuration → Permissions → Resource-based policy**.
3. Check the bucket's **Properties → Event notifications** target ARN points to the right function and region.

#### Scenario B: `AccessDeniedException` on DynamoDB or SNS
1. Open `/aws/lambda/file-processor` in CloudWatch Logs and read the exact denied action and resource ARN.
2. Verify `TABLE_NAME` and `SNS_TOPIC_ARN` environment variables match the IAM policy region, account ID, and name.

#### Scenario C: URL-encoded filenames break lookup
1. Spaces or special characters arrive encoded (e.g., `my+report%201.pdf`).
2. `unquote_plus` in the handler decodes keys cleanly before saving or reading.

## 7. Lessons Learned

In a production environment, I would extend this pipeline with:

- **Dead-Letter Queue (SQS DLQ) + On-Failure destination:** Capture events that fail after Lambda retries so zero uploaded documents are silently lost.
- **Content inspection beyond file extension:** Verify magic bytes / MIME type (and optional malware scanning) instead of trusting filename extensions alone.
- **Idempotency & duplicate protection:** Add conditional DynamoDB writes (`attribute_not_exists(fileKey)`) or use an `ETag`/version ID so retried S3 events never overwrite existing audit records.
- **Separate output prefix or bucket:** Route processed derivatives into a dedicated bucket/prefix so downstream writes never re-trigger the ingestion function.
- **Infrastructure as Code (SAM / Terraform):** Replace manual CLI setup with a single deployable template including S3 notifications, DLQ, alarms on Lambda `Errors`, and log retention.
