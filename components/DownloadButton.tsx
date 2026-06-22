"use client";

import { Download, Copy, Check } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { cn } from "@/lib/utils";

type DownloadButtonProps = {
  href?: string;
  command?: string;
  label?: string;
  className?: string;
  compact?: boolean;
};

const cooldownSeconds = 30;

export function DownloadButton({ href, command, label = "立即下载", className, compact }: DownloadButtonProps) {
  const key = useMemo(() => `software-nav-download:${href || command || label}`, [command, href, label]);
  const [remaining, setRemaining] = useState(0);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const readRemaining = () => {
      const until = Number(window.localStorage.getItem(key) || 0);
      const next = Math.max(0, Math.ceil((until - Date.now()) / 1000));
      setRemaining(next);
    };

    readRemaining();
    const timer = window.setInterval(readRemaining, 500);
    return () => window.clearInterval(timer);
  }, [key]);

  async function handleClick() {
    if (remaining > 0) {
      return;
    }

    const until = Date.now() + cooldownSeconds * 1000;
    window.localStorage.setItem(key, String(until));
    setRemaining(cooldownSeconds);

    if (command) {
      await window.navigator.clipboard.writeText(command);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
      return;
    }

    if (href) {
      const opened = window.open(href, "_blank", "noopener,noreferrer");
      if (!opened) {
        window.location.assign(href);
      }
    }
  }

  const disabled = remaining > 0;
  const Icon = command ? (copied ? Check : Copy) : Download;
  const text = disabled ? `请等待 ${remaining} 秒` : copied ? "已复制" : command ? "复制命令" : label;

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={disabled}
      className={cn(
        "inline-flex h-9 items-center justify-center gap-1.5 rounded-[6px] bg-brand-600 px-3 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:bg-slate-300",
        compact && "h-8 px-2.5 text-xs",
        className
      )}
      title={command ? "复制安装命令" : "通过本站下载接口跳转"}
    >
      <Icon className="h-4 w-4" />
      <span>{text}</span>
    </button>
  );
}


