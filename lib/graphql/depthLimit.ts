import { GraphQLError, Kind, type ASTNode, type ValidationContext, type ValidationRule } from "graphql";

/** Deepest selection nesting the API accepts. The app's own operations stay well under this. */
export const MAX_QUERY_DEPTH = 8;

/**
 * Rejects queries nested deeper than `max`. The schema has cycles (Workload -> recentJobs -> Job -> workload),
 * so without this a single public request could ask for an arbitrarily deep tree.
 */
export function depthLimit(max = MAX_QUERY_DEPTH): ValidationRule {
  return (context: ValidationContext) => {
    const fragments = new Map(context.getDocument().definitions.flatMap((d) => (d.kind === Kind.FRAGMENT_DEFINITION ? [[d.name.value, d] as const] : [])));

    const depthOf = (node: ASTNode, depth: number, seen: Set<string>): number => {
      switch (node.kind) {
        case Kind.FIELD: {
          if (!node.selectionSet) return depth;
          return Math.max(depth, ...node.selectionSet.selections.map((s) => depthOf(s, depth + 1, seen)));
        }
        case Kind.INLINE_FRAGMENT:
          return Math.max(depth, ...node.selectionSet.selections.map((s) => depthOf(s, depth, seen)));
        case Kind.FRAGMENT_SPREAD: {
          const name = node.name.value;
          const frag = fragments.get(name);
          if (!frag || seen.has(name)) return depth;
          const next = new Set(seen).add(name);
          return Math.max(depth, ...frag.selectionSet.selections.map((s) => depthOf(s, depth, next)));
        }
        default:
          return depth;
      }
    };

    return {
      OperationDefinition(op) {
        const depth = Math.max(0, ...op.selectionSet.selections.map((s) => depthOf(s, 1, new Set())));
        if (depth > max) {
          context.reportError(
            new GraphQLError(`Query is nested ${depth} levels deep; the limit is ${max}.`, {
              nodes: [op],
              extensions: { code: "BAD_USER_INPUT" },
            }),
          );
        }
      },
    };
  };
}
