// A restricted login identity, not a learning-platform command role or enrolment.
export const DISCUSSION_ONLY = "DISCUSSION_ONLY";
export const discussionOnly = (user) => user?.role === DISCUSSION_ONLY;
export function discussionApiAllowed(path, method) {
  return (
    (method === "GET" &&
      ["/api/auth/me", "/api/messages", "/api/group-discussion"].includes(
        path,
      )) ||
    (method === "POST" &&
      ["/api/auth/logout", "/api/auth/password", "/api/messages"].includes(
        path,
      ))
  );
}
