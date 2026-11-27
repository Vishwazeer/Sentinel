import type { JobFilter } from "@/lib/jobs/schema";

/** Renders the GraphQL operation equivalent to a filter, shown in the "View generated GraphQL" disclosure. */
export function buildGraphQL(filter: JobFilter): string {
  const args: string[] = [];
  const enumList = (vals: string[]) => `[${vals.join(", ")}]`;
  if (filter.status?.length) args.push(`status: ${enumList(filter.status)}`);
  if (filter.region?.length) args.push(`region: ${enumList(filter.region)}`);
  if (filter.kind?.length) args.push(`kind: ${enumList(filter.kind)}`);
  if (filter.tier?.length) args.push(`tier: ${enumList(filter.tier)}`);
  if (filter.sinceDays) args.push(`sinceDays: ${filter.sinceDays}`);
  if (filter.search) args.push(`search: ${JSON.stringify(filter.search)}`);
  const filterArg = args.length ? `, filter: { ${args.join(", ")} }` : "";
  return [
    "query AskSentinel {",
    `  backupJobs(first: 50${filterArg}) {`,
    "    totalCount",
    "    pageInfo { endCursor hasNextPage }",
    "    edges {",
    "      node { id workloadName region status startedAt durationSec }",
    "    }",
    "  }",
    "}",
  ].join("\n");
}
