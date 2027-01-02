// OpenAPI description of the public HTTP API, for API clients, code
// generators and AI agents that read /openapi.json.

const ok = (description: string, schema: object = { type: "object" }) => ({
  description,
  content: { "application/json": { schema } },
});
const error = (description: string) => ok(description, { $ref: "#/components/schemas/Error" });
const query = (name: string, description: string, schema: object = { type: "integer", minimum: 0 }, required = false) => ({
  name,
  in: "query",
  required,
  description,
  schema,
});
const days = query("days", "How many days back to look, counting today.", { type: "integer", minimum: 1, maximum: 365, default: 30 });
const keyed = { security: [{ ingestKey: [] }] };
const money = { type: "number", description: "USD" };

const SPEC = {
  openapi: "3.1.0",
  info: {
    title: "FiscaLLM API",
    version: "1.0.0",
    summary: "AI usage limits by plan, metering for any model (self-hosted or wrapped), AI cost and margin per user, LLM prices and cost estimates.",
    description:
      "FiscaLLM limits AI usage by plan (free, trial, paid, a product, or your own plan names set with /v1/users/plan — no RevenueCat or Stripe needed) and shows what each user of an AI app costs in AI next to what that user pays. It meters any model: hosted APIs, a Claude/Codex SaaS wrapper, or a self-hosted model (Qwen on vLLM/Ollama) priced with /v1/model-prices. The price endpoints are public. Sending usage, checking a user's allowance and reading margins need an app's ingest key. An MCP server is at https://fiscallm.com/api/mcp.",
    license: { name: "MIT", identifier: "MIT" },
    contact: { name: "FiscaLLM", url: "https://github.com/magna56/fiscallm/issues" },
  },
  externalDocs: { description: "Docs", url: "https://fiscallm.com/docs" },
  servers: [{ url: "https://fiscallm.com/api" }],
  tags: [
    { name: "Prices", description: "Public. No key. CORS enabled." },
    { name: "Usage", description: "Send AI usage. Needs the app's ingest key." },
    { name: "Limits", description: "Ask whether a user may make another AI call and how much of their plan's allowance is left. Needs the app's ingest key." },
    { name: "Margins", description: "Read cost, revenue and margin. Needs the app's ingest key." },
  ],
  paths: {
    "/v1/prices": {
      get: {
        tags: ["Prices"],
        operationId: "listPrices",
        summary: "Current list prices of LLM models",
        parameters: [
          query("provider", "Only this provider's models.", { type: "string", enum: ["openai", "anthropic", "google"] }),
          query("q", "Only models whose ID contains this text.", { type: "string" }),
        ],
        responses: {
          "200": ok("Prices in USD per million tokens.", {
            type: "object",
            properties: {
              currency: { type: "string" },
              unit: { type: "string" },
              tier: { type: "string" },
              checked: { type: "string", format: "date", description: "When the table was last checked against the providers' pricing pages." },
              count: { type: "integer" },
              models: { type: "array", items: { $ref: "#/components/schemas/ModelPrice" } },
            },
          }),
        },
      },
    },
    "/v1/prices/{model}": {
      get: {
        tags: ["Prices"],
        operationId: "getPrice",
        summary: "Current list price of one model",
        parameters: [{ name: "model", in: "path", required: true, description: 'Model ID, e.g. "gpt-4o-mini". Dated IDs and provider prefixes resolve.', schema: { type: "string" } }],
        responses: {
          "200": ok("The model's price.", { type: "object", properties: { checked: { type: "string", format: "date" }, model: { $ref: "#/components/schemas/ModelPrice" } } }),
          "404": error("Unknown model."),
        },
      },
    },
    "/v1/estimate": {
      get: {
        tags: ["Prices"],
        operationId: "estimateCost",
        summary: "USD cost of a call from its token counts",
        parameters: [
          query("model", "Model ID.", { type: "string" }, true),
          query("input", "Prompt tokens per call, including any cached ones."),
          query("output", "Reply tokens per call."),
          query("cached", "How many of the prompt tokens are read from the prompt cache."),
          query("cache_write", "Prompt tokens written to the cache (Anthropic)."),
          query("calls", "Number of calls like this one.", { type: "integer", minimum: 1, default: 1 }),
        ],
        responses: {
          "200": ok("The estimate.", {
            type: "object",
            properties: {
              provider: { type: "string" },
              model: { type: "string" },
              costUsd: { ...money, description: "USD for one call." },
              calls: { type: "integer" },
              totalUsd: { ...money, description: "USD for all calls." },
              checked: { type: "string", format: "date" },
            },
          }),
          "400": error("A parameter is missing or not a number."),
          "404": error("Unknown model."),
        },
      },
    },
    "/v1/events": {
      post: {
        ...keyed,
        tags: ["Usage"],
        operationId: "sendEvents",
        summary: "Send AI usage events",
        description: "Up to 100 events per request. An event whose id was already received is ignored, so retrying is safe. Never send prompts or responses.",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { type: "object", required: ["events"], properties: { events: { type: "array", maxItems: 100, items: { $ref: "#/components/schemas/Event" } } } },
            },
          },
        },
        responses: {
          "202": ok("Stored.", { type: "object", properties: { accepted: { type: "integer" }, duplicates: { type: "integer" }, unpriced: { type: "integer" } } }),
          "401": error("Missing or invalid key."),
          "403": error("The app is over its monthly event limit."),
        },
      },
    },
    "/v1/check": {
      post: {
        ...keyed,
        tags: ["Limits"],
        operationId: "checkAllowance",
        summary: "May this user make another AI call, and how much is left?",
        description:
          "Call before each AI call. The user's plan comes from RevenueCat or Stripe (no record means free), from a plan you stored with /v1/users/plan, or from the plan you send. Limits are set per plan on the app's Limits page. Answers are cached for up to 10 seconds; usage counts once the call is tracked, so a limit can be passed slightly by calls made at the same moment. Guide: https://fiscallm.com/docs#plan-limits",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["userId"],
                properties: {
                  userId: { type: "string", description: "The same ID usage is sent with." },
                  plan: { type: "string", description: "Optional. Use this plan's limits instead of the plan known from billing." },
                },
              },
            },
          },
        },
        responses: {
          "200": ok("The answer.", {
            type: "object",
            required: ["allow", "plan", "limits"],
            properties: {
              allow: { type: "boolean" },
              reason: { type: "string", description: "Why the user is refused. Absent when allowed." },
              plan: { type: "string", description: 'free, trial or paid, or the plan that was sent.' },
              productId: { type: ["string", "null"] },
              limitsFrom: { type: ["string", "null"], description: "The plan name whose limits apply, or null when none do." },
              limits: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    period: { type: "string", enum: ["day", "month", "total"], description: "UTC day, UTC calendar month, or never resets." },
                    unit: { type: "string", enum: ["requests", "usd", "tokens"], description: "requests = AI calls (one tracked event each); tokens = input+output+cached+cache-write." },
                    limit: { type: "number" },
                    used: { type: "number" },
                    remaining: { type: "number" },
                    resetsAt: { type: ["string", "null"], format: "date-time" },
                  },
                },
              },
              credits: {
                type: ["object", "null"],
                description: "Buyable-credit balance, or null when credits are not configured. coveringOverflow is true when credits keep the user allowed past a token cap.",
                properties: {
                  enabled: { type: "boolean" },
                  balance: { type: "number" },
                  buckets: { type: "object", properties: { promo: { type: "number" }, purchased: { type: "number" } } },
                  tokensPerCredit: { type: "integer", description: "Tokens one credit buys (default 1000)." },
                  coveringOverflow: { type: "boolean" },
                  overflow: { type: "boolean" },
                },
              },
              spentToday: money,
              spent30d: money,
              dailyLimit: { type: ["number", "null"], description: "Blocking per-user daily budget in USD, if set." },
              monthlyLimit: { type: ["number", "null"], description: "Blocking per-user 30-day budget in USD, if set." },
            },
          }),
          "400": error("userId is missing."),
          "401": error("Missing or invalid key."),
        },
      },
    },
    "/v1/credits/grant": {
      post: {
        ...keyed,
        tags: ["Limits"],
        operationId: "grantCredits",
        summary: "Grant buyable credits to a user",
        description:
          "For top-ups sold outside RevenueCat/Stripe (mapped products there grant automatically) and promos. Idempotent on idempotencyKey. Grants turn credits on with defaults (1 credit = 1,000 tokens) if they were off. Guide: https://fiscallm.com/credits",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["userId", "credits", "idempotencyKey"],
                properties: {
                  userId: { type: "string" },
                  credits: { type: "number", exclusiveMinimum: 0 },
                  bucket: { type: "string", enum: ["promo", "purchased"], description: "Default purchased; promo burns first." },
                  idempotencyKey: { type: "string", description: "Your order id; retries reuse it." },
                },
              },
            },
          },
        },
        responses: {
          "200": ok("The user's credit status.", { type: "object" }),
          "400": error("A field is missing or invalid."),
          "401": error("Missing or invalid key."),
        },
      },
    },
    "/v1/credits/balance": {
      get: {
        ...keyed,
        tags: ["Limits"],
        operationId: "creditBalance",
        summary: "A user's credit balance",
        parameters: [{ name: "userId", in: "query", required: true, schema: { type: "string" } }],
        responses: {
          "200": ok("The user's credit status (enabled false when credits are not configured).", { type: "object" }),
          "400": error("userId is missing."),
          "401": error("Missing or invalid key."),
        },
      },
    },
    "/v1/users/plan": {
      post: {
        ...keyed,
        tags: ["Limits"],
        operationId: "setUserPlan",
        summary: "Set a user's plan yourself (no RevenueCat or Stripe needed)",
        description:
          "For products whose own database knows the plan: self-hosted-model apps, SaaS wrappers, teams, promo access. An unexpired manual plan is what /v1/check enforces, ahead of the RevenueCat/Stripe record; a plan sent to /v1/check directly still wins for that call. Send plan null (or omit it) to clear. In the SDKs: meter.setPlan(userId, plan, { expiresAt }) / meter.set_plan(user_id, plan, expires_at=...). Guide: https://fiscallm.com/docs#any-model",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["userId"],
                properties: {
                  userId: { type: "string", description: "The same ID usage is sent with." },
                  plan: { type: ["string", "null"], description: 'Your plan name, e.g. "free", "pro", "team". Add a limit for it on the Limits page. Null or omitted clears the manual plan.' },
                  expiresAt: { type: ["string", "null"], format: "date-time", description: "When the plan stops applying, e.g. the end of the paid period. Omit for no expiry." },
                },
              },
            },
          },
        },
        responses: {
          "200": ok("The stored plan (plan null when cleared).", {
            type: "object",
            properties: { userId: { type: "string" }, plan: { type: ["string", "null"] }, expiresAt: { type: ["string", "null"], format: "date-time" } },
          }),
          "400": error("userId is missing or a field is invalid."),
          "401": error("Missing or invalid key."),
        },
      },
    },
    "/v1/model-prices": {
      get: {
        ...keyed,
        tags: ["Usage"],
        operationId: "listModelPrices",
        summary: "Your custom model prices ($/1M tokens)",
        description:
          "Prices you set for models with no list price (self-hosted) or at negotiated rates. Also editable in the dashboard under Settings → Model prices. Guide: https://fiscallm.com/guides/meter-self-hosted-llm-per-user",
        responses: {
          "200": ok("Custom prices in USD per million tokens.", {
            type: "object",
            properties: {
              prices: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    provider: { type: "string", description: 'e.g. "self-hosted".' },
                    model: { type: "string" },
                    inputPerMtok: { type: "number", description: "USD per million input tokens." },
                    outputPerMtok: { type: "number", description: "USD per million output tokens." },
                    createdAt: { type: "string", format: "date-time" },
                  },
                },
              },
            },
          }),
          "401": error("Missing or invalid key."),
        },
      },
      post: {
        ...keyed,
        tags: ["Usage"],
        operationId: "setModelPrice",
        summary: "Set a model's price in $/1M tokens",
        description:
          "Price a self-hosted model from your GPU cost (hourly cost / sustained tokens per hour), or record a negotiated rate. Applies to events received from then on; setting the same provider and model again replaces the price. Guide: https://fiscallm.com/docs#prices",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["model", "inputPerMtok", "outputPerMtok"],
                properties: {
                  provider: { type: "string", description: 'Default "self-hosted".' },
                  model: { type: "string", description: 'Model name as sent with usage, e.g. "Qwen/Qwen3-32B".' },
                  inputPerMtok: { type: "number", minimum: 0, description: "USD per million input tokens." },
                  outputPerMtok: { type: "number", minimum: 0, description: "USD per million output tokens." },
                },
              },
            },
          },
        },
        responses: {
          "200": ok("The stored price.", { type: "object" }),
          "400": error("A field is missing or invalid."),
          "401": error("Missing or invalid key."),
        },
      },
      delete: {
        ...keyed,
        tags: ["Usage"],
        operationId: "deleteModelPrice",
        summary: "Remove a custom model price",
        description: "Body { provider?, model }, or ?provider=&model= for clients that cannot send a DELETE body.",
        parameters: [
          query("provider", 'Default "self-hosted".', { type: "string" }),
          query("model", "Model name, as an alternative to the body.", { type: "string" }),
        ],
        requestBody: {
          required: false,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["model"],
                properties: { provider: { type: "string", description: 'Default "self-hosted".' }, model: { type: "string" } },
              },
            },
          },
        },
        responses: {
          "200": ok("Removed (deleted false when there was no such price).", {
            type: "object",
            properties: { ok: { type: "boolean" }, deleted: { type: "boolean" } },
          }),
          "400": error("model is missing."),
          "401": error("Missing or invalid key."),
        },
      },
    },
    "/v1/otel/v1/traces": {
      post: {
        ...keyed,
        tags: ["Usage"],
        operationId: "sendOtlpTraces",
        summary: "Send OpenTelemetry traces (OTLP/HTTP)",
        description:
          'Point an OTLP/HTTP exporter at https://fiscallm.com/api/v1/otel. Spans that follow the GenAI semantic conventions become usage events; other spans are ignored. Set the "user.id" attribute. JSON or protobuf, gzip allowed. Guide: https://fiscallm.com/integrations/opentelemetry',
        requestBody: {
          required: true,
          content: { "application/json": { schema: { type: "object" } }, "application/x-protobuf": { schema: { type: "string", format: "binary" } } },
        },
        responses: {
          "200": ok("Stored. partialSuccess lists AI call spans that were skipped, for example for having no user ID.", {
            type: "object",
            properties: { partialSuccess: { type: "object", properties: { rejectedSpans: { type: "integer" }, errorMessage: { type: "string" } } } },
          }),
          "401": error("Missing or invalid key."),
        },
      },
    },
    "/v1/otel/v1/logs": {
      post: {
        ...keyed,
        tags: ["Usage"],
        operationId: "sendOtlpLogs",
        summary: "Send Claude Code usage (OTLP/HTTP logs)",
        description:
          'Point Claude Code\'s OpenTelemetry logs exporter here for spend per developer and team. Only "claude_code.api_request" events are read (model, tokens, Claude Code\'s cost, the developer); every other log record is dropped. JSON or protobuf, gzip allowed. Guide: https://fiscallm.com/integrations/claude-code',
        requestBody: {
          required: true,
          content: { "application/json": { schema: { type: "object" } }, "application/x-protobuf": { schema: { type: "string", format: "binary" } } },
        },
        responses: {
          "200": ok("Stored. partialSuccess lists model call events that were skipped, for example for having no user.", {
            type: "object",
            properties: { partialSuccess: { type: "object", properties: { rejectedLogRecords: { type: "integer" }, errorMessage: { type: "string" } } } },
          }),
          "401": error("Missing or invalid key."),
        },
      },
    },
    "/v1/litellm": {
      post: {
        ...keyed,
        tags: ["Usage"],
        operationId: "sendLiteLlmLogs",
        summary: "Receive LiteLLM's generic_api logging callback",
        description:
          "LiteLLM posts its standard logging payload here after each request. The cost LiteLLM worked out is stored as is. Guide: https://fiscallm.com/integrations/litellm",
        requestBody: { required: true, content: { "application/json": { schema: { type: "array", items: { type: "object" } } } } },
        responses: {
          "200": ok("Stored.", {
            type: "object",
            properties: {
              accepted: { type: "integer" },
              duplicates: { type: "integer" },
              skipped: { type: "object", properties: { failedRequests: { type: "integer" }, noUser: { type: "integer" }, badTime: { type: "integer" } } },
            },
          }),
          "401": error("Missing or invalid key."),
        },
      },
    },
    "/v1/metrics/overview": {
      get: {
        ...keyed,
        tags: ["Margins"],
        operationId: "getMarginOverview",
        summary: "AI cost, revenue and margin of the app over a period",
        parameters: [days],
        responses: {
          "200": ok("Totals and a daily series.", {
            type: "object",
            properties: {
              days: { type: "integer" },
              costUsd: money,
              revenueUsd: money,
              marginUsd: money,
              costShare: { type: ["number", "null"], description: "AI cost divided by revenue." },
              requests: { type: "integer" },
              unmatchedCostUsd: { ...money, description: "Cost of users with no revenue record." },
            },
          }),
          "401": error("Missing or invalid key."),
        },
      },
    },
    "/v1/metrics/users": {
      get: {
        ...keyed,
        tags: ["Margins"],
        operationId: "listUsersByMargin",
        summary: "Each user's AI cost, revenue and margin, worst margin first",
        parameters: [
          days,
          query("limit", "How many users to return.", { type: "integer", minimum: 1, maximum: 500, default: 50 }),
          query("losing", "Only users whose AI cost is above their revenue.", { type: "boolean", default: false }),
        ],
        responses: {
          "200": ok("Users.", {
            type: "object",
            properties: {
              days: { type: "integer" },
              users: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    userId: { type: "string" },
                    state: { type: ["string", "null"] },
                    productId: { type: ["string", "null"] },
                    costUsd: money,
                    revenueUsd: money,
                    marginUsd: money,
                    requests: { type: "integer" },
                  },
                },
              },
            },
          }),
          "401": error("Missing or invalid key."),
        },
      },
    },
    "/v1/metrics/plans": {
      get: {
        ...keyed,
        tags: ["Margins"],
        operationId: "getPlanMargins",
        summary: "AI cost, revenue and margin of each plan or product",
        parameters: [days],
        responses: {
          "200": ok("Plans.", {
            type: "object",
            properties: {
              days: { type: "integer" },
              plans: {
                type: "array",
                items: {
                  type: "object",
                  properties: { productId: { type: "string" }, users: { type: "integer" }, revenueUsd: money, costUsd: money, marginUsd: money, costShare: { type: ["number", "null"] } },
                },
              },
            },
          }),
          "401": error("Missing or invalid key."),
        },
      },
    },
    "/v1/metrics/breakdown": {
      get: {
        ...keyed,
        tags: ["Margins"],
        operationId: "getCostBreakdown",
        summary: "AI cost split by model and by feature",
        parameters: [days],
        responses: { "200": ok("Cost by model and by feature."), "401": error("Missing or invalid key.") },
      },
    },
  },
  components: {
    securitySchemes: {
      ingestKey: { type: "http", scheme: "bearer", description: "The app's ingest key, from the app's Setup page. Keep it on your backend." },
    },
    schemas: {
      Error: { type: "object", properties: { error: { type: "string" }, hint: { type: "string" } } },
      ModelPrice: {
        type: "object",
        required: ["id", "provider", "inputPerMtok", "outputPerMtok"],
        properties: {
          id: { type: "string" },
          provider: { type: "string" },
          inputPerMtok: { type: "number", description: "USD per million input tokens." },
          outputPerMtok: { type: "number", description: "USD per million output tokens." },
          cachedInputPerMtok: { type: "number", description: "USD per million input tokens read from the prompt cache." },
          cacheWritePerMtok: { type: "number", description: "USD per million input tokens written to the prompt cache." },
          longContext: { type: "object", description: "Rates that apply above a prompt size (overTokens)." },
          unitPrices: { type: "object", description: "Per image, second, minute or character, for media models." },
          next: { type: "object", description: "An announced price change, with effectiveFrom." },
          url: { type: "string", format: "uri" },
        },
      },
      Event: {
        type: "object",
        required: ["id", "userId", "ts", "provider", "model"],
        properties: {
          id: { type: "string", format: "uuid", description: "A UUID you generate. Retries reuse it." },
          userId: { type: "string", description: "The same ID your billing has for this user." },
          ts: { type: "string", format: "date-time", description: "Up to 90 days old." },
          provider: { type: "string", description: 'e.g. "openai", "anthropic", or "self-hosted" for a model you run (price it with /v1/model-prices).' },
          model: { type: "string" },
          inputTokens: { type: "integer", description: "Excluding cache reads and writes." },
          outputTokens: { type: "integer" },
          cachedTokens: { type: "integer" },
          cacheWriteTokens: { type: "integer" },
          costUsd: { type: "number", description: "Optional exact cost. Overrides the price table." },
          feature: { type: "string" },
          jobId: { type: "string" },
        },
      },
    },
  },
};

export function GET() {
  return Response.json(SPEC, { headers: { "access-control-allow-origin": "*", "cache-control": "public, max-age=3600" } });
}
