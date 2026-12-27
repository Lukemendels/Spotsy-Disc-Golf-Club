import React, { useEffect, useState } from "react";
import { Download } from "lucide-react";

interface InstallPrompt extends Event {
  prompt(): Promise<void>;
}

export const PWAInstaller: React.FC = () => {
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  useEffect(() => {
    const offer = (event: Event) => {
      event.preventDefault();
      setPrompt(event as InstallPrompt);
    };
    window.addEventListener("beforeinstallprompt", offer);
    return () => window.removeEventListener("beforeinstallprompt", offer);
  }, []);

  if (!prompt) return null;
  return (
    <button className="flex items-center mx-auto px-4 rounded-lg justify-center gap-2 py-2 bg-white text-sm font-semibold text-green-800"
      onClick={() => { void prompt.prompt(); setPrompt(null); }}>
      <Download className="w-4 h-4" /> Install Spotsy Disc Golf
    </button>
  );
};
