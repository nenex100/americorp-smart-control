"use client";
import { useSyncExternalStore } from "react";
import { Wifi, WifiOff } from "lucide-react";

function subscribe(cb: () => void) {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
}

export function useOnline() {
  return useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
}

export function ConnectionIndicator() {
  const online = useOnline();
  return online ? (
    <span className="hidden items-center gap-1 text-xs text-emerald-600 sm:flex" title="Conectado"><Wifi className="size-4" /> En línea</span>
  ) : (
    <span className="flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-700" role="status">
      <WifiOff className="size-4" /> Sin conexión — los envíos no se realizarán
    </span>
  );
}
