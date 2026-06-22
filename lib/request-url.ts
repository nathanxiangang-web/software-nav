function getHostname(host: string) {
  if (host.startsWith("[")) {
    return host.slice(1, host.indexOf("]"));
  }

  return host.split(":")[0];
}

function isUsableHost(host?: string | null) {
  if (!host) {
    return false;
  }

  const hostname = getHostname(host.trim()).toLowerCase();
  return Boolean(hostname) && hostname !== "0.0.0.0" && hostname !== "::";
}

function firstHeaderValue(value?: string | null) {
  return value?.split(",")[0]?.trim();
}

export function getRequestOrigin(request: Request) {
  const configuredOrigin = process.env.APP_PUBLIC_URL || process.env.NEXT_PUBLIC_APP_URL;
  if (configuredOrigin) {
    return configuredOrigin.replace(/\/$/, "");
  }

  const requestUrl = new URL(request.url);
  const forwardedProto = firstHeaderValue(request.headers.get("x-forwarded-proto"));
  const proto = forwardedProto || requestUrl.protocol.replace(":", "");
  const forwardedHost = firstHeaderValue(request.headers.get("x-forwarded-host"));
  const host = firstHeaderValue(request.headers.get("host"));

  if (isUsableHost(forwardedHost)) {
    return `${proto}://${forwardedHost}`;
  }

  if (isUsableHost(host)) {
    return `${proto}://${host}`;
  }

  const referer = request.headers.get("referer");
  if (referer) {
    try {
      const refererUrl = new URL(referer);
      if (isUsableHost(refererUrl.host)) {
        return refererUrl.origin;
      }
    } catch {
      // Ignore malformed referer values.
    }
  }

  return requestUrl.origin;
}

export function buildRequestUrl(request: Request, path: string) {
  return new URL(path, getRequestOrigin(request));
}