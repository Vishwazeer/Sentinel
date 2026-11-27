import { createSentinelYoga } from "@/lib/graphql/yoga";

export const dynamic = "force-dynamic";

// GraphiQL is on so reviewers can open /api/graphql in a browser and explore the schema.
const yoga = createSentinelYoga({ graphiql: true });

function handle(request: Request) {
  return yoga.handleRequest(request, {});
}

export { handle as GET, handle as POST, handle as OPTIONS };
