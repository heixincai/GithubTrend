"use client";

import { useEffect, useState } from "react";
import { CloseIcon } from "./icons";

const DISMISSED_KEY = "githubtrend-mobile-install-dismissed";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export function MobileInstallHint() {
  const [visible, setVisible] = useState(false);
  const [mode, setMode] = useState<"android" | "ios">("android");
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);

  useEffect(() => {
    const isTouchPhone = window.matchMedia("(max-width: 650px)").matches
      && window.matchMedia("(pointer: coarse)").matches;
    const standalone = window.matchMedia("(display-mode: standalone)").matches
      || Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
    if (!isTouchPhone || standalone || localStorage.getItem(DISMISSED_KEY) === "1") return;

    setMode(/iPhone|iPad|iPod/i.test(navigator.userAgent) ? "ios" : "android");
    setVisible(true);

    function capturePrompt(event: Event) {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    }
    function installed() {
      setVisible(false);
      setInstallPrompt(null);
    }
    window.addEventListener("beforeinstallprompt", capturePrompt);
    window.addEventListener("appinstalled", installed);
    return () => {
      window.removeEventListener("beforeinstallprompt", capturePrompt);
      window.removeEventListener("appinstalled", installed);
    };
  }, []);

  function dismiss() {
    localStorage.setItem(DISMISSED_KEY, "1");
    setVisible(false);
  }

  async function install() {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === "accepted") setVisible(false);
    setInstallPrompt(null);
  }

  if (!visible) return null;

  return (
    <aside className="mobile-install-hint" aria-label="安装到手机桌面">
      <div>
        <strong>安装到安卓桌面</strong>
        <p>{mode === "android"
          ? "可像普通 App 一样全屏打开。Chrome 菜单中选择“安装应用”或“添加到主屏幕”。"
          : "Safari 分享菜单中选择“添加到主屏幕”，即可像 App 一样打开。"}</p>
      </div>
      <div className="mobile-install-actions">
        {installPrompt && <button className="primary-button" onClick={() => void install()}>立即安装</button>}
        <button className="quiet-button" onClick={dismiss}>知道了</button>
      </div>
      <button className="mobile-install-close" onClick={dismiss} aria-label="关闭安装提示"><CloseIcon /></button>
    </aside>
  );
}
