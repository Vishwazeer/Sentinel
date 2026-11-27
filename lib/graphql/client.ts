import { ApolloClient, HttpLink, InMemoryCache } from "@apollo/client";
import { relayStylePagination } from "@apollo/client/utilities";

export function makeApolloClient() {
  return new ApolloClient({
    link: new HttpLink({ uri: "/api/graphql" }),
    cache: new InMemoryCache({
      typePolicies: {
        Workload: {
          fields: {
            // Cursor pagination for the drawer's job history: "Load more" appends, runBackupNow prepends.
            recentJobs: relayStylePagination(),
          },
        },
        Region: { keyFields: ["id"] },
        SlaPolicy: { keyFields: ["id"] },
        Overview: { keyFields: [] },
      },
    }),
    defaultOptions: {
      watchQuery: { fetchPolicy: "cache-and-network", nextFetchPolicy: "cache-first" },
    },
  });
}
