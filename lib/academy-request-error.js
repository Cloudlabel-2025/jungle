const temporaryStorageErrors = new Set([
  "MongoNetworkError",
  "MongoNetworkTimeoutError",
  "MongoServerSelectionError",
  "MongooseServerSelectionError",
  "MongoPoolClearedError",
]);

export function academyRequestError(error) {
  if (error.status)
    return { status: error.status, body: { error: error.message } };
  if (temporaryStorageErrors.has(error.name))
    return {
      status: 503,
      body: {
        code: "ACADEMY_STORAGE_UNAVAILABLE",
        error:
          "College storage could not be reached. Your device draft is retained. Try Save again when the connection is ready.",
      },
    };
  return {
    status: 503,
    body: {
      error:
        "Learning tools are temporarily unavailable. Your saved progress is retained.",
    },
  };
}
