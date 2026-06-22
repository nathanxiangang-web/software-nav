import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "电脑常用软件导航站",
  description: "面向 Windows 用户的常用软件分类导航和下载入口。"
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}

