"use client";

import { useEffect, useState } from "react";
import { Download, Share, Smartphone, X } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const APK_URL =
  process.env.NEXT_PUBLIC_ANDROID_APK_URL?.trim() ||
  "https://expo.dev/artifacts/eas/Y7V5AfRKAjn2LFtuCGwTJJzZBwvjyE1jld7UqlviKG4.apk";

export default function InstallAppButton({
  variant = "header",
}: {
  variant?: "header" | "bottom";
}) {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);
  const [showHelpModal, setShowHelpModal] = useState(false);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }

    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone ===
        true;
    if (standalone) {
      setIsInstalled(true);
      return;
    }

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIos(/iphone|ipad|ipod/.test(ua));
    setIsAndroid(/android/.test(ua));

    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handler);

    const installedHandler = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };
    window.addEventListener("appinstalled", installedHandler);

    return () => {
      window.removeEventListener("beforeinstallprompt", handler);
      window.removeEventListener("appinstalled", installedHandler);
    };
  }, []);

  if (isInstalled) return null;

  async function handleInstallClick() {
    // If Android APK URL is configured and user is on Android (or desktop wanting APK), open modal or direct download
    if (APK_URL && isAndroid) {
      window.open(APK_URL, "_blank", "noopener,noreferrer");
      return;
    }
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setDeferredPrompt(null);
      }
      return;
    }
    setShowHelpModal(true);
  }

  return (
    <>
      {variant === "bottom" ? (
        <button
          type="button"
          onClick={() => void handleInstallClick()}
          className="flex flex-col items-center gap-1 py-1 text-orange-400 hover:text-orange-300"
        >
          <Download className="h-5 w-5" />
          <span>Get App</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => void handleInstallClick()}
          className="inline-flex items-center gap-1.5 rounded-full border border-orange-500/40 bg-orange-500/15 px-3 py-1.5 text-xs font-semibold text-orange-300 transition hover:bg-orange-500/25"
        >
          <Download className="h-3.5 w-3.5" />
          <span>{APK_URL ? "Download App" : "Install App"}</span>
        </button>
      )}

      {showHelpModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setShowHelpModal(false)}
        >
          <div
            className="app-card w-full max-w-sm rounded-3xl p-6 text-left shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">
                Get WedSelect on Your Phone
              </h3>
              <button
                onClick={() => setShowHelpModal(false)}
                className="rounded-xl p-1 text-zinc-400 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {APK_URL && (
              <div className="mt-4">
                <a
                  href={APK_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-orange-500 to-orange-600 py-3 text-xs font-semibold text-white shadow-lg shadow-orange-600/25"
                >
                  <Smartphone className="h-4 w-4" />
                  Download Android App (.apk)
                </a>
                <p className="mt-2 text-[11px] text-zinc-400">
                  Open the downloaded file on your Android phone and tap Install.
                </p>
              </div>
            )}

            {isIos ? (
              <div className="mt-4 space-y-2 text-xs leading-relaxed text-zinc-300">
                <p>
                  1. Tap the <strong>Share</strong> button{" "}
                  <Share className="inline h-3.5 w-3.5 text-orange-400" /> at
                  the bottom of Safari.
                </p>
                <p>
                  2. Scroll down and tap <strong>Add to Home Screen</strong>.
                </p>
                <p>
                  3. Tap <strong>Add</strong> — WedSelect will appear on your
                  home screen.
                </p>
              </div>
            ) : (
              !APK_URL && (
                <div className="mt-4 space-y-2 text-xs leading-relaxed text-zinc-300">
                  <p>
                    1. Open your browser menu (<strong>⋮</strong> in
                    Chrome/Edge).
                  </p>
                  <p>
                    2. Tap <strong>Install app</strong> or{" "}
                    <strong>Add to Home screen</strong>.
                  </p>
                  <p>3. WedSelect will install directly on your phone.</p>
                </div>
              )
            )}

            <button
              onClick={() => setShowHelpModal(false)}
              className="mt-5 w-full rounded-full border border-white/15 py-2.5 text-xs font-semibold text-zinc-300 hover:bg-white/5"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </>
  );
}
