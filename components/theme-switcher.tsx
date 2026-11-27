"use client";

import { useEffect, useRef, useState } from "react";
import { THEMES, type ThemeId } from "@/lib/theme";
import { CheckIcon, ExternalIcon, PaletteIcon } from "./icons";

interface Props {
  theme: ThemeId;
  onChange: (theme: ThemeId) => void;
}

export function ThemeSwitcher({ theme, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const current = THEMES.find((item) => item.id === theme) || THEMES[0];

  useEffect(() => {
    if (!open) return;
    function close(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  return (
    <div className="theme-switcher" ref={rootRef}>
      <button
        className="quiet-button theme-trigger"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-haspopup="dialog"
      >
        <PaletteIcon />
        <span className="theme-trigger-label">{current.name}</span>
        <span className="theme-mini-swatches" aria-hidden="true">
          {current.swatches.map((swatch) => <i key={swatch} style={{ background: swatch }} />)}
        </span>
      </button>

      {open && (
        <div className="theme-popover" role="dialog" aria-label="选择主题">
          <div className="theme-popover-heading">
            <div><strong>界面主题</strong><small>选择后自动保存在本机</small></div>
            <span>5 套</span>
          </div>
          <div className="theme-options">
            {THEMES.map((item) => (
              <button
                key={item.id}
                className={item.id === theme ? "theme-option active" : "theme-option"}
                onClick={() => onChange(item.id)}
              >
                <span className="theme-preview" style={{ background: item.swatches[0] }}>
                  {item.swatches.slice(1).map((swatch) => <i key={swatch} style={{ background: swatch }} />)}
                </span>
                <span className="theme-option-copy">
                  <strong>{item.name}</strong>
                  <small>{item.description}</small>
                </span>
                {item.id === theme && <CheckIcon className="theme-check" />}
              </button>
            ))}
          </div>
          <p className="theme-credit">配色灵感来自开源主题社区</p>
          <div className="theme-sources">
            {THEMES.map((item) => (
              <a key={item.id} href={item.url} target="_blank" rel="noreferrer" title={`${item.source}（新窗口打开）`}>
                {item.source.split("/")[1]} <ExternalIcon />
              </a>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
