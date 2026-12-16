export interface ChatLocation {
  version: 1;
  type: "location";
  latitude: number;
  longitude: number;
  name?: string;
  address?: string;
}

const numericCoordinate = (raw: string): number | null => {
  const value = raw.trim();
  if (!/^-?(?:\d+\.?\d*|\.\d+)$/.test(value)) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

export const validateCoordinates = (latitude: string, longitude: string) => {
  const lat = numericCoordinate(latitude);
  const lng = numericCoordinate(longitude);
  if (lat === null || lng === null || lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { latitude: lat, longitude: lng };
};

export const parseGoogleMapsCoordinates = (rawUrl: string) => {
  let url: URL;
  try { url = new URL(rawUrl.trim()); } catch { return null; }
  const allowedHosts = new Set(["google.com", "www.google.com", "maps.google.com"]);
  if (url.protocol !== "https:" || !allowedHosts.has(url.hostname.toLowerCase()) || url.port || url.username || url.password) return null;
  if (!url.pathname.toLowerCase().startsWith("/maps")) return null;

  const candidates = [url.searchParams.get("q"), url.searchParams.get("query"), url.searchParams.get("ll")];
  for (const candidate of candidates) {
    const match = candidate?.match(/^\s*(-?(?:\d+\.?\d*|\.\d+))\s*,\s*(-?(?:\d+\.?\d*|\.\d+))\s*$/);
    if (match) {
      const coords = validateCoordinates(match[1], match[2]);
      if (coords) return coords;
    }
  }
  const pathMatch = url.pathname.match(/\/@(-?(?:\d+\.?\d*|\.\d+)),(-?(?:\d+\.?\d*|\.\d+))(?:,|$)/);
  return pathMatch ? validateCoordinates(pathMatch[1], pathMatch[2]) : null;
};

export const googleMapsUrl = (latitude: number, longitude: number) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${latitude},${longitude}`)}`;
