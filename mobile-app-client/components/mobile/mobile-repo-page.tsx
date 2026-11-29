"use client";

import { useEffect, useState } from "react";
import { MobileRepoReader } from "./mobile-repo-reader";

export function MobileRepoPage() {
  const [fullName, setFullName] = useState("");
  useEffect(() => {
    setFullName(new URLSearchParams(window.location.search).get("repo")?.trim() || "");
  }, []);
  if (!fullName) return <main className="reader-shell"><div className="reader-loading">正在读取项目…</div></main>;
  return <MobileRepoReader fullName={fullName} />;
}
