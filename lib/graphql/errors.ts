/**
 * Plain Error carrying GraphQL `extensions`. graphql-js copies `extensions` from the original error,
 * so this survives being wrapped without relying on `instanceof GraphQLError` across module realms.
 */
export class ApiError extends Error {
  readonly extensions: { code: string };
  constructor(message: string, code: string) {
    super(message);
    this.name = "ApiError";
    this.extensions = { code };
  }
}
