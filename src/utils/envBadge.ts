export function isTestDeploymentSite(): boolean {
  if (typeof window === "undefined") return false;
  const host = window.location.hostname.toLowerCase();
  return (
    host.includes("-test") ||
    host.includes("-git-dev-") ||
    host === "localhost" ||
    host === "127.0.0.1"
  );
}
