import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function maskTarget(target: string) {
  try {
    const url = new URL(target);
    const path = url.pathname.length > 16 ? `${url.pathname.slice(0, 12)}...${url.pathname.slice(-8)}` : url.pathname;
    return `${url.origin}${path}`;
  } catch {
    if (target.length <= 18) {
      return target;
    }
    return `${target.slice(0, 10)}...${target.slice(-6)}`;
  }
}

