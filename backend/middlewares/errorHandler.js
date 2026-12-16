import AppError from "../utils/AppError.js";

export function notFoundHandler(req, res) {
  return res.status(404).json({
    success: false,
    message: "Route not found",
  });
}

export function errorHandler(err, req, res, _next) {
  let statusCode = 500;
  let message = "Internal server error";

  if (err instanceof AppError || (err?.isOperational && err?.statusCode < 500)) {
    statusCode = err.statusCode || 400;
    message = err.message || "Request failed";
  } else if (err?.type === "entity.parse.failed" || (err instanceof SyntaxError && err?.status === 400)) {
    statusCode = 400;
    message = "Invalid JSON payload";
  } else if (err?.name === "ValidationError") {
    statusCode = 400;
    message = "Validation failed";
  } else if (err?.name === "CastError") {
    statusCode = 400;
    message = "Invalid identifier format";
  } else if (err?.code === 11000) {
    statusCode = 409;
    message = "Resource already exists";
  }

  if (statusCode >= 500 && process.env.NODE_ENV !== "test") {
    console.error(`[error] ${req.method} ${req.originalUrl}:`, err?.message || err);
  }

  const responseBody = {
    success: false,
    message,
  };

  if (err instanceof AppError && err.code) {
    responseBody.code = err.code;
  }

  return res.status(statusCode).json(responseBody);
}
