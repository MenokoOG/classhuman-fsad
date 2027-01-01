"use client";

import { useEffect } from "react";
import { NO_CRYPTO_MESSAGE } from "@/components/providers/use-sha256";
import { logBoundaryError } from "@/lib/log-boundary-error";

/** Why download and upload are off where the browser has no Web Crypto. Logs the fact once per place it shows. */
export function CryptoNotice() {
  useEffect(() => {
    logBoundaryError("progress-file", "NO_WEB_CRYPTO");
  }, []);
  return <p className="notice">{NO_CRYPTO_MESSAGE}</p>;
}
