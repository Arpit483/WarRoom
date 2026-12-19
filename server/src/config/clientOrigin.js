export function getClientOrigin() {
  return process.env.CLIENT_URL?.replace(/\/+$/, '') || false;
}
