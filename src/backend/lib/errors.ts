export class AppError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, detail: string) {
    super(detail);
    this.status = status;
    this.code = code;
  }
}

export const badRequest = (code: string, detail: string) => new AppError(400, code, detail);
export const unauthorized = (detail = 'Authentication required') => new AppError(401, 'unauthorized', detail);
export const forbidden = (code: string, detail: string) => new AppError(403, code, detail);
export const notFound = (what: string) => new AppError(404, 'not_found', `${what} not found`);
export const conflict = (code: string, detail: string) => new AppError(409, code, detail);
export const unprocessable = (code: string, detail: string) => new AppError(422, code, detail);
