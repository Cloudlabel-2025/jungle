// Avoid synthesized IPv6/DNS64 routes on networks where Atlas IPv4 works.
// TLS, authentication and Atlas access-list checks remain enforced by the driver.
export function mongoNetworkOptions(env = process.env) {
  const family = env.MONGODB_IP_FAMILY || "4";
  const timeouts = { connectTimeoutMS: 8000 };
  if (family === "auto") return { ...timeouts, autoSelectFamily: true };
  if (!["4", "6"].includes(String(family)))
    throw new Error("MONGODB_IP_FAMILY must be 4, 6 or auto.");
  return { ...timeouts, family: Number(family) };
}
