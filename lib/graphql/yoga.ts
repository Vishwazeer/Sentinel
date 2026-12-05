import { createYoga, type Plugin } from "graphql-yoga";
import { depthLimit } from "./depthLimit";
import { ApiError } from "./errors";
import { schema } from "./schema";

/** Error codes that are safe (and useful) to show the client verbatim. Everything else is masked. */
const EXPOSED = new Set(["BAD_USER_INPUT", "BACKUP_BLOCKED", "NOT_FOUND"]);

function codeOf(err: unknown): string | undefined {
  const e = err as { extensions?: { code?: unknown }; originalError?: unknown } | null;
  const code = e?.extensions?.code ?? (e?.originalError as { extensions?: { code?: unknown } } | undefined)?.extensions?.code;
  return typeof code === "string" ? code : undefined;
}

const depthLimitPlugin: Plugin = {
  onValidate: ({ addValidationRule }) => addValidationRule(depthLimit()),
};

export function createSentinelYoga(options: { graphiql?: boolean } = {}) {
  return createYoga({
    schema,
    graphqlEndpoint: "/api/graphql",
    logging: false,
    graphiql: options.graphiql
      ? { title: "Sentinel GraphQL", defaultQuery: "{ overview { successRate protectedTb openAnomalies } }" }
      : false,
    fetchAPI: { Response },
    plugins: [depthLimitPlugin],
    maskedErrors: {
      // Duck-typed (not instanceof) so it works even if a bundler loads graphql twice.
      maskError(error, message) {
        if (EXPOSED.has(codeOf(error) ?? "")) return error as Error;
        return new ApiError(message, "INTERNAL_SERVER_ERROR");
      },
    },
  });
}
