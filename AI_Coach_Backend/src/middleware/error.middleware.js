
function errorMiddleware(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  const statusCode =
    Number.isInteger(err.statusCode) && err.statusCode >= 400
      ? err.statusCode
      : Number.isInteger(err.status) && err.status >= 400
        ? err.status
        : 500;

  if (statusCode >= 500) {
    console.error("API error:", err);
  }

  const message =
    statusCode >= 500 && process.env.NODE_ENV === "production"
      ? "Internal server error"
      : err.message || "Something went wrong";

  return res.status(statusCode).json({
    success: false,
    message,
  });
}

export default errorMiddleware;
