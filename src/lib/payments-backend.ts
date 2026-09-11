import { supabase } from "@/integrations/supabase/client";

const backendUrl = import.meta.env.VITE_PAYMENTS_BACKEND_URL?.replace(/\/$/, "");

type ChargeInput = {
  clientOrderId: string;
  amountUsd: number;
  billingData?: Record<string, unknown>;
};

type PayoutInput = {
  amountUsd: number;
  method: string;
  countryCode: string;
  destination: Record<string, string>;
  egpRate?: number;
};

async function callBackend<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (!backendUrl) {
    throw new Error("VITE_PAYMENTS_BACKEND_URL is not configured");
  }

  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("You must be signed in to use payments");

  const response = await fetch(`${backendUrl}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...init.headers,
    },
  });

  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.error ?? "Payments request failed");
  return body as T;
}

export function createPaymentIntention(input: ChargeInput) {
  return callBackend<{ clientSecret: string; paymobIntentionId: string; checkoutUrl: string }>("/api/payments/charge", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function listPayoutMethods(countryCode: string) {
  return callBackend<{ methods: Array<{ id: string; label: string }> }>(
    `/api/payouts/methods?countryCode=${encodeURIComponent(countryCode)}`,
    { method: "GET" },
  );
}

export function requestBackendPayout(input: PayoutInput) {
  return callBackend<{ status: string; result: unknown }>("/api/payouts/request", {
    method: "POST",
    body: JSON.stringify(input),
  });
}