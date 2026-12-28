const API_BASE = "";

export type LinkItem = {
  shortCode: string;
  shortUrl: string;
  originalUrl: string;
  customAlias: boolean;
  expiresAt: string;
  createdAt: string;
};

export class ApiError extends Error {
  status: number;
  retryAfter: number | null;

  constructor(message: string, status: number, retryAfter: number | null) {
    super(message);
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

async function parseError(response: Response): Promise<never> {
  const retryAfterHeader = response.headers.get("Retry-After");
  const retryAfter = retryAfterHeader ? Number(retryAfterHeader) : null;
  let message = `Request failed with ${response.status}`;

  try {
    const body = (await response.json()) as { error?: string };
    if (body.error) {
      message = body.error;
    }
  } catch {
    // Keep the fallback message when the body is empty.
  }

  throw new ApiError(message, response.status, retryAfter);
}

export type CreateLinkInput = {
  url: string;
  customAlias?: string;
  expiresAt?: string;
};

export async function createLink({
  input,
  idempotencyKey,
}: {
  input: CreateLinkInput;
  idempotencyKey: string;
}): Promise<LinkItem> {
  const response = await fetch(`${API_BASE}/api/links`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": idempotencyKey,
    },
    body: JSON.stringify(input),
  });

  if (!response.ok) {
    await parseError(response);
  }

  return response.json() as Promise<LinkItem>;
}

export function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}
