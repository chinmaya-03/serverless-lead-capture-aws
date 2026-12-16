import { randomUUID } from "node:crypto";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, PutCommand } from "@aws-sdk/lib-dynamodb";
import { SESClient, SendEmailCommand } from "@aws-sdk/client-ses";

// Set these in the Lambda console: Configuration > Environment variables
const { TABLE_NAME, SENDER_EMAIL, RECEIVER_EMAIL, ALLOWED_ORIGIN } = process.env;

const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const ses = new SESClient({});

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_LENGTH = { name: 100, email: 254, phone: 30, message: 2000 };

export const handler = async (event) => {
  let lead;
  try {
    lead = parseLead(event.body);
  } catch (err) {
    return respond(400, { error: err.message });
  }

  const item = { id: randomUUID(), ...lead, createdAt: new Date().toISOString() };

  try {
    await ddb.send(new PutCommand({ TableName: TABLE_NAME, Item: item }));
  } catch (err) {
    console.error("Failed to save lead", err);
    return respond(500, { error: "Internal error" });
  }

  // The lead is already saved, so a failed email must not fail the request:
  // the visitor would retry and create a duplicate.
  try {
    await sendNotification(item);
  } catch (err) {
    console.error("Lead saved but email failed", item.id, err);
  }

  console.log("Lead captured", item.id); // log the id only, never personal data
  return respond(200, { ok: true, id: item.id });
};

function parseLead(rawBody) {
  let body;
  try {
    body = JSON.parse(rawBody);
  } catch {
    throw new Error("Request body must be valid JSON");
  }

  const lead = {};
  for (const [field, max] of Object.entries(MAX_LENGTH)) {
    const value = body?.[field] ?? "";
    if (typeof value !== "string") throw new Error(`${field} must be text`);
    if (value.length > max) throw new Error(`${field} is too long`);
    lead[field] = value.trim();
  }

  if (!lead.name || !lead.email) throw new Error("name and email are required");
  if (!EMAIL_RE.test(lead.email)) throw new Error("email is not valid");
  return lead;
}

function sendNotification({ id, name, email, phone, message, createdAt }) {
  return ses.send(
    new SendEmailCommand({
      Source: SENDER_EMAIL,
      Destination: { ToAddresses: [RECEIVER_EMAIL] },
      ReplyToAddresses: [email],
      Message: {
        Subject: { Data: `New lead: ${name.replace(/\s+/g, " ")}`, Charset: "UTF-8" },
        Body: {
          Text: {
            Charset: "UTF-8",
            Data: [
              `Name: ${name}`,
              `Email: ${email}`,
              `Phone: ${phone || "-"}`,
              `Message: ${message || "-"}`,
              `Lead ID: ${id}`,
              `Time: ${createdAt}`,
            ].join("\n"),
          },
        },
      },
    })
  );
}

function respond(statusCode, body) {
  return {
    statusCode,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
    },
    body: JSON.stringify(body),
  };
}
