export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code?: string,
  ) {
    super(message);
    this.name = "HttpError";
  }
}

export const badRequest = (msg: string, code?: string) => new HttpError(400, msg, code);
export const unauthorized = (msg = "Please sign in to continue.") => new HttpError(401, msg, "unauthorized");
export const forbidden = (msg = "You don't have permission to do that.") => new HttpError(403, msg, "forbidden");
/** Used for both "missing" and "no access" so we don't leak document existence. */
export const notFound = (msg = "Document not found.") => new HttpError(404, msg, "not_found");
export const conflict = (msg: string, code = "conflict") => new HttpError(409, msg, code);
