function notFoundHandler(_req, res) {
  return res.status(404).json({ message: "Route not found." });
}

function errorHandler(error, _req, res, _next) {
  console.error(error);
  const statusCode = error.statusCode || 500;
  return res.status(statusCode).json({ message: error.message || "Server error" });
}

module.exports = {
  notFoundHandler,
  errorHandler,
};
