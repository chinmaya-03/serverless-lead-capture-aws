# Deployment guide

Uses the AWS Console, plus the AWS CLI for a few commands. Use **us-east-1** for everything. Commands are written for PowerShell; run them from the project root.

Replace these placeholders as you go:

| Placeholder | Where to find it |
|---|---|
| `ACCOUNT_ID` | Top-right menu in the console (no dashes) |
| `YOUR_BUCKET_NAME` | You choose it; must be globally unique |
| `DISTRIBUTION_ID` | CloudFront distribution page |
| `YOUR_VERIFIED_EMAIL` | The address you verify in SES |

Before you start, create a $1 budget alert under **Billing > Budgets**. It warns you but does not stop charges.

## Phase 1: Host the website

1. Create the bucket and upload the site. Leave **Block Public Access on** and static website hosting off.

   ```powershell
   aws s3 mb s3://YOUR_BUCKET_NAME --region us-east-1
   aws s3 sync frontend s3://YOUR_BUCKET_NAME
   ```

2. Create a CloudFront distribution:
   - If asked for a pricing plan, choose **pay-as-you-go**. It has a monthly free allowance and is simple to delete.
   - Origin: your S3 bucket, not the website endpoint.
   - Allow private S3 bucket access (Origin Access Control).
   - Do not enable WAF; it is billed separately on pay-as-you-go.
   - No custom domain or certificate.
3. In the distribution settings, set **Default root object** to `index.html`.
4. Under **Error pages**, map 403 to `/404.html` with response code 404. A private bucket returns 403 for missing files.
5. Check the bucket policy. If CloudFront did not add one, use [s3-bucket-policy.json](../iam/s3-bucket-policy.json).
6. Wait for deployment to finish, then open `https://xxxx.cloudfront.net`. **Note this URL.**

## Phase 2: Build the backend

1. **SES:** under **Identities**, create an email address identity and click the link in the verification email. New accounts are in the SES sandbox, where both sender and receiver must be verified. Using one address for both is simplest.
2. **DynamoDB:** create the table.

   ```powershell
   aws dynamodb create-table --table-name ContactMessages --attribute-definitions "AttributeName=id,AttributeType=S" --key-schema "AttributeName=id,KeyType=HASH" --billing-mode PAY_PER_REQUEST --region us-east-1
   ```

3. **IAM:** create the policy `Epicreads_policy` from [lambda-policy.json](../iam/lambda-policy.json) with the placeholders replaced. Then create the role `Epicreads_role` (trusted service: Lambda) and attach it.
4. **Lambda:** create `epicreads_contactus` with a current Node.js runtime and the existing role `Epicreads_role`.
   - Paste [index.mjs](../lambda/index.mjs) into the editor and click **Deploy**.
   - Under **Configuration > General configuration**, set the timeout to 10 seconds.
   - Under **Configuration > Environment variables**, add:

     | Key | Value |
     |---|---|
     | `TABLE_NAME` | `ContactMessages` |
     | `SENDER_EMAIL` | Your verified email |
     | `RECEIVER_EMAIL` | Your verified email |
     | `ALLOWED_ORIGIN` | `https://xxxx.cloudfront.net` (no trailing slash) |

   - Test it with [test-event.json](../lambda/test-event.json). Expect `statusCode: 200`, a new item in the table and an email. Check spam too.
5. **API Gateway:** create a **REST API** named `EpicReads_api`.
   - Create the resource `epicreads_resource`.
   - Create a **POST** method: Lambda function, **Lambda proxy integration on**, `epicreads_contactus`.
   - On the resource, choose **Enable CORS**. Tick Default 4XX, Default 5XX and POST, and set the origin to your CloudFront URL.
   - Choose **Deploy API** with a new stage named `prod`.
   - In the stage settings, set throttling to a rate of 5 and a burst of 10 to limit abuse.

## Phase 3: Connect and test

1. Test the API:

   ```powershell
   $url = "https://API_ID.execute-api.us-east-1.amazonaws.com/prod/epicreads_resource"
   Invoke-RestMethod -Method Post -Uri $url -ContentType "application/json" -Body '{"name":"Test User","email":"user@example.com"}'
   ```

2. Put the same URL in `frontend/js/config.js`, then upload it and clear the CloudFront cache:

   ```powershell
   aws s3 sync frontend s3://YOUR_BUCKET_NAME
   aws cloudfront create-invalidation --distribution-id DISTRIBUTION_ID --paths "/*"
   ```

3. Submit the form on the CloudFront URL. Check the success message, the DynamoDB item, the email and the CloudWatch log.

Test from the CloudFront URL, not a local file: the API only accepts browser requests from that origin.

## Screenshots to take before cleanup

Save them in `docs/screenshots/`. Hide your account ID and email address.

- Live site with the form success message
- DynamoDB item
- Notification email
- CloudWatch log
- API Gateway resource view

## Common errors

| Problem | Likely cause |
|---|---|
| CloudFront shows AccessDenied | Bucket policy missing, or default root object not set |
| CORS error in the browser | `ALLOWED_ORIGIN` does not match the site URL exactly, or the API was not redeployed after enabling CORS |
| API returns 400 for a valid lead | Lambda proxy integration is off |
| Lead saved but no email | Address not verified in SES, or wrong identity in the IAM policy; check CloudWatch |
| Form still uses the old API URL | CloudFront cache not cleared |

## Cleanup

1. Disable the CloudFront distribution, wait, then delete it.
2. Empty and delete the S3 bucket: `aws s3 rb s3://YOUR_BUCKET_NAME --force`
3. Delete the API, the Lambda function and the DynamoDB table.
4. Delete the SES identity, the IAM role and policy, and the CloudWatch log group `/aws/lambda/epicreads_contactus`.
