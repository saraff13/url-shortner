import { useMutation } from "@tanstack/react-query";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ApiError, createLink, isValidHttpUrl, type LinkItem } from "./api";

export default function App() {
  const [url, setUrl] = useState("");
  const [customAlias, setCustomAlias] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [created, setCreated] = useState<LinkItem | null>(null);
  const [copied, setCopied] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  // Kept after a failed submission so retrying the same details reuses the key.
  const pendingSubmission = useRef<{ details: string; key: string } | null>(null);

  const createMutation = useMutation({
    mutationFn: createLink,
    onSuccess: (link) => {
      pendingSubmission.current = null;
      setCreated(link);
      setCopied(false);
      setUrl("");
      setCustomAlias("");
      setExpiresAt("");
      setFormError(null);
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 429) {
        setCooldown(error.retryAfter ?? 60);
        setFormError(`Rate limited. Try again in ${error.retryAfter ?? 60}s.`);
        return;
      }
      setFormError(error instanceof Error ? error.message : "Could not create link");
    },
  });

  useEffect(() => {
    if (cooldown <= 0) {
      return;
    }

    const timer = window.setInterval(() => {
      setCooldown((current) => Math.max(0, current - 1));
    }, 1000);

    return () => window.clearInterval(timer);
  }, [cooldown]);

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);

    if (!isValidHttpUrl(url)) {
      setFormError("Enter a valid https URL.");
      return;
    }

    if (expiresAt) {
      const expiry = new Date(expiresAt);
      const maxExpiry = Date.now() + 7 * 24 * 60 * 60 * 1000;
      if (Number.isNaN(expiry.getTime()) || expiry.getTime() <= Date.now()) {
        setFormError("Expiry must be in the future.");
        return;
      }
      if (expiry.getTime() > maxExpiry) {
        setFormError("Expiry cannot be more than 7 days from now.");
        return;
      }
    }

    const input = {
      url,
      customAlias: customAlias.trim() || undefined,
      expiresAt: expiresAt ? new Date(expiresAt).toISOString() : undefined,
    };
    const details = JSON.stringify(input);
    if (pendingSubmission.current?.details !== details) {
      pendingSubmission.current = { details, key: crypto.randomUUID() };
    }

    createMutation.mutate({ input, idempotencyKey: pendingSubmission.current.key });
  }

  async function copyShortUrl() {
    if (!created) {
      return;
    }

    try {
      await navigator.clipboard.writeText(created.shortUrl);
    } catch {
      const input = document.createElement("textarea");
      input.value = created.shortUrl;
      document.body.appendChild(input);
      input.select();
      document.execCommand("copy");
      input.remove();
    }

    setCopied(true);
  }

  return (
    <main className="page">
      <header>
        <p className="eyebrow">Weekend project</p>
        <h1>URL Shortener</h1>
        <p className="lede">Paste a long URL and get a short link you can share.</p>
      </header>

      <section className="card">
        <h2>Create a short link</h2>
        <form onSubmit={onSubmit} className="form">
          <label>
            Original URL
            <input
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              placeholder="https://example.com/very/long/path"
              required
            />
          </label>
          <div className="row">
            <label>
              Custom alias
              <input
                value={customAlias}
                onChange={(event) => setCustomAlias(event.target.value)}
                placeholder="optional"
              />
            </label>
            <label>
              Expires at
              <input
                type="datetime-local"
                value={expiresAt}
                onChange={(event) => setExpiresAt(event.target.value)}
              />
              <span className="hint">Optional. Defaults to 7 days, max 7 days.</span>
            </label>
          </div>
          {formError ? <p className="error">{formError}</p> : null}
          <button type="submit" disabled={createMutation.isPending || cooldown > 0}>
            {cooldown > 0
              ? `Wait ${cooldown}s`
              : createMutation.isPending
                ? "Creating..."
                : "Shorten URL"}
          </button>
        </form>

        {created ? (
          <div className="result">
            <div>
              <a href={created.shortUrl} target="_blank" rel="noreferrer">
                {created.shortUrl}
              </a>
              <p className="hint">
                Expires {new Date(created.expiresAt).toLocaleString()}
              </p>
            </div>
            <button type="button" onClick={() => void copyShortUrl()}>
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
        ) : null}
      </section>
    </main>
  );
}
