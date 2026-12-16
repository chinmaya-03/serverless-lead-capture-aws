# Serverless Lead Capture on AWS

A landing page with a lead form and a fully serverless backend. Each submission is validated, stored in DynamoDB and emailed to the business owner. There are no servers to manage, and at low traffic it costs close to nothing.

## Architecture

![Architecture: CloudFront and S3 serve the site; API Gateway and Lambda process leads into DynamoDB and SES](docs/architecture.svg)

1. CloudFront serves the static site over HTTPS from a private S3 bucket.
2. The form sends a JSON `POST` from the browser to API Gateway.
3. Lambda validates the input and saves the lead to DynamoDB.
4. Lambda sends a notification through SES, with Reply-To set to the lead's address.

## Design decisions

- **Private S3 bucket.** Only this CloudFront distribution can read it, through Origin Access Control.
- **Least-privilege IAM.** The Lambda role can write to one table, send from one SES identity and write to its own logs.
- **Save first, then email.** If SES fails, the lead is still stored and the error is logged.
- **No personal data in logs.** Only the lead ID is logged.
- **Lambda proxy integration.** Validation and server errors reach the browser with their real HTTP status codes.
- **No custom domain.** Route 53 and ACM were left out to keep costs near zero. They can be added without changing the backend.

## Project structure

```
frontend/   Static site (HTML, CSS, JavaScript)
lambda/     Lambda function and a console test event
iam/        Policies for the Lambda role and the S3 bucket
docs/       Architecture diagram, deployment guide and screenshots
```

## Deploy it yourself

Follow the [deployment guide](docs/DEPLOYMENT.md). It covers setup, testing, common errors and cleanup.
