/**
 * Operational application error with an explicit HTTP status code.
 */
class AppError extends Error {
  constructor(message, statusCode = 500, code = "") {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    if (code) {
      this.code = code;
    }
    this.isOperational = true;
    Error.captureStackTrace?.(this, this.constructor);
  }
}

export default AppError;
