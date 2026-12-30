"use client";

import { useState } from "react";

export default function CopyInviteLinkButton({ link }: { link: string }) {
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  async function copyLink() {
    setError("");
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setError("Unable to copy. Please select and copy the link above.");
    }
  }

  return (
    <div className="invite-copy-actions">
      <button type="button" className="primary-button" onClick={copyLink}>
        {copied ? "Copied!" : "Copy invitation link"}
      </button>
      {error && <small role="alert" className="form-error">{error}</small>}
    </div>
  );
}
