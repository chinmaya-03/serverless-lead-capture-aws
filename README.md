# Serverless Lead Capture on AWS

A landing page with a lead form and a fully serverless backend. Each submission is validated, stored in DynamoDB and emailed to the business owner. There are no servers to manage, and at low traffic it costs close to nothing.

## Architecture

![Serverless lead capture architecture on AWS](docs/architecture.png)

*Reference architecture from the original tutorial. This project uses the default CloudFront URL, so Route 53 and Certificate Manager are not included.*

The request flow in this project:

```mermaid
flowchart LR
    U[Visitor] -->|HTTPS| CF[CloudFront]
    CF -->|Origin Access Control| S3[(S3: private bucket)]
    U -->|POST lead| API[API Gateway]
    API --> L[Lambda: Node.js]
    L --> DB[(DynamoDB)]
    L --> SES[SES]
    L --> CW[CloudWatch Logs]
    SES --> O[Business owner]
```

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

## Credits

- Architecture diagram and project idea: the "Build a Serverless Lead Capture on AWS" tutorial by [Pravin Mishra](https://github.com/pravinmishraaws/Ebook).
- Landing page template: [TemplateMo 588 Ebook Landing](https://templatemo.com/tm-588-ebook-landing).
