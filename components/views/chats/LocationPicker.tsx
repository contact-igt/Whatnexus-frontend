"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, Crosshair, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { googleMapsUrl, parseGoogleMapsCoordinates, validateCoordinates } from "./locationUtils";
import type { ChatLocation } from "./locationUtils";

interface LocationPickerProps {
  open: boolean;
  isDarkMode: boolean;
  isPending: boolean;
  conversationKey: string;
  onOpenChange: (open: boolean) => void;
  onSend: (location: ChatLocation, conversationKey: string) => Promise<boolean>;
}

export const LocationPicker = ({ open, isDarkMode, isPending, conversationKey, onOpenChange, onSend }: LocationPickerProps) => {
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [mapsLink, setMapsLink] = useState("");
  const [error, setError] = useState("");
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [locating, setLocating] = useState(false);
  const requestId = useRef(0);
  const lastConversationKey = useRef(conversationKey);
  const coordinates = useMemo(() => validateCoordinates(latitude, longitude), [latitude, longitude]);
  const dark = isDarkMode;

  useEffect(() => {
    requestId.current += 1;
    setLocating(false);
    setError("");
    if (lastConversationKey.current !== conversationKey) {
      lastConversationKey.current = conversationKey;
      setLatitude(""); setLongitude(""); setName(""); setAddress(""); setMapsLink(""); setAccuracy(null);
    }
  }, [conversationKey, open]);

  const closePicker = useCallback(() => {
    requestId.current += 1;
    setLocating(false);
    onOpenChange(false);
  }, [onOpenChange]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isPending) closePicker();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, isPending, closePicker]);

  const locate = () => {
    setError("");
    if (!window.isSecureContext) {
      setError("Current location requires a secure (HTTPS) page. Enter coordinates or paste a Google Maps link instead.");
      return;
    }
    if (!navigator.geolocation) {
      setError("This browser does not provide location access. Enter coordinates or paste a Google Maps link instead.");
      return;
    }
    const id = ++requestId.current;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (requestId.current !== id) return;
        setLatitude(String(position.coords.latitude));
        setLongitude(String(position.coords.longitude));
        setAccuracy(Number.isFinite(position.coords.accuracy) ? position.coords.accuracy : null);
        setLocating(false);
      },
      (geoError) => {
        if (requestId.current !== id) return;
        setLocating(false);
        setError(geoError.code === geoError.PERMISSION_DENIED
          ? "Location permission was denied. You can enter coordinates manually."
          : geoError.code === geoError.TIMEOUT
            ? "Location lookup timed out. Try again or enter coordinates manually."
            : "Current location is unavailable. Enter coordinates manually.");
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 },
    );
  };

  const applyMapsLink = () => {
    const parsed = parseGoogleMapsCoordinates(mapsLink);
    if (!parsed) {
      setError("Paste a full Google Maps URL that contains explicit coordinates. Place and shortened links are not supported.");
      return;
    }
    setLatitude(String(parsed.latitude));
    setLongitude(String(parsed.longitude));
    setAccuracy(null);
    setError("");
  };

  const submit = async () => {
    if (!coordinates || isPending) return;
    setError("");
    const location: ChatLocation = {
      version: 1,
      type: "location",
      ...coordinates,
      ...(name.trim() ? { name: name.trim() } : {}),
      ...(address.trim() ? { address: address.trim() } : {}),
    };
    if (location.name && location.name.length > 256) { setError("Location name must be 256 characters or fewer."); return; }
    if (location.address && location.address.length > 1024) { setError("Location address must be 1024 characters or fewer."); return; }
    let sent = false;
    try { sent = await onSend(location, conversationKey); }
    catch { setError("Location could not be sent. Please try again."); }
    if (sent) {
      setLatitude(""); setLongitude(""); setName(""); setAddress(""); setMapsLink(""); setAccuracy(null);
      closePicker();
    }
  };

  const panel = dark ? "text-white" : "text-slate-900";

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!isPending) { if (next) onOpenChange(true); else closePicker(); } }}>
      <DialogContent role="dialog" aria-modal="true" aria-labelledby="location-picker-title" className={`max-h-[calc(100dvh-3rem)] max-w-md overflow-hidden p-5 sm:p-6 ${dark ? "bg-[#202c33] border-white/10" : "bg-white border-slate-200"}`}>
        <DialogHeader className="shrink-0 pr-10">
          <DialogTitle id="location-picker-title" className={panel}>Share a location</DialogTitle>
          <DialogDescription className={dark ? "text-white/55" : "text-slate-500"}>Choose a point to preview before sending it in WhatsApp.</DialogDescription>
        </DialogHeader>
        <div className="flex min-h-0 flex-1 flex-col gap-3">
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain pr-1">
          <Button type="button" onClick={locate} disabled={locating || isPending} className="w-full bg-[#00a884] text-white hover:bg-[#008f72]"><Crosshair size={16} />{locating ? "Finding current location…" : "Use current location"}</Button>
          {accuracy !== null && <p className={`-mt-2 text-xs ${dark ? "text-white/50" : "text-slate-500"}`}>Reported accuracy: about {Math.round(accuracy)} m</p>}
          <div className="space-y-2">
            <Input isDarkMode={dark} id="location-maps-link" label="Google Maps link" value={mapsLink} onChange={(event) => setMapsLink(event.target.value)} placeholder="Paste a full Google Maps URL with coordinates" className="rounded-lg py-2.5" />
            <div className="flex justify-end"><Button type="button" variant="outline" onClick={applyMapsLink} disabled={!mapsLink.trim() || isPending} className={dark ? "border-white/15 text-white" : "border-slate-300 text-slate-700"}>Use link</Button></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input isDarkMode={dark} id="location-latitude" label="Latitude" inputMode="decimal" autoComplete="off" value={latitude} onChange={(event) => setLatitude(event.target.value)} placeholder="13.0827" className="rounded-lg py-2.5" />
            <Input isDarkMode={dark} id="location-longitude" label="Longitude" inputMode="decimal" autoComplete="off" value={longitude} onChange={(event) => setLongitude(event.target.value)} placeholder="80.2707" className="rounded-lg py-2.5" />
          </div>
          <div className="space-y-3">
            <Input isDarkMode={dark} id="location-name" label="Name (optional)" maxLength={256} value={name} onChange={(event) => setName(event.target.value)} className="rounded-lg py-2.5" />
            <Input isDarkMode={dark} id="location-address" label="Address (optional)" maxLength={1024} value={address} onChange={(event) => setAddress(event.target.value)} className="rounded-lg py-2.5" />
          </div>
          {coordinates && <div className={`flex items-start gap-3 rounded-lg border p-3 ${dark ? "border-emerald-400/15 bg-emerald-400/5" : "border-emerald-200 bg-emerald-50"}`}>
            <MapPin size={18} className="mt-0.5 shrink-0 text-[#00a884]" /><div className="min-w-0 flex-1"><p className={`font-semibold ${panel}`}>{name.trim() || "Location preview"}</p>{address.trim() && <p className={`mt-0.5 break-words text-sm ${dark ? "text-white/65" : "text-slate-600"}`}>{address.trim()}</p>}<p className={`mt-1 text-xs tabular-nums ${dark ? "text-white/45" : "text-slate-500"}`}>{coordinates.latitude}, {coordinates.longitude}</p><a href={googleMapsUrl(coordinates.latitude, coordinates.longitude)} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-xs font-semibold text-emerald-600 underline underline-offset-2">Preview in Google Maps</a></div>
          </div>}
          {error && <p role="alert" className="flex items-start gap-2 text-sm text-red-500"><AlertCircle size={16} className="mt-0.5 shrink-0" />{error}</p>}
          {!coordinates && (latitude || longitude) && !error && <p className="text-xs text-amber-600">Enter a valid latitude (-90 to 90) and longitude (-180 to 180).</p>}
          </div>
          <div className="flex shrink-0 flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" onClick={closePicker} disabled={isPending} className={dark ? "border-white/15 text-white" : "border-slate-300 text-slate-700"}>Cancel</Button>
            <Button type="button" onClick={submit} disabled={!coordinates || isPending} isLoading={isPending} loadingText="Sending…" className="bg-[#00a884] text-white hover:bg-[#008f72]">Send Location</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
