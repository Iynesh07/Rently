import type { NextRequest } from "next/server";
import { ApiError, bearerToken, errorResponse, json, readJson, viewerFromToken, type ApiCtx } from "@/lib/api/core";
import * as auth from "@/lib/api/auth-handlers";
import * as catalog from "@/lib/api/catalog-handlers";
import * as me from "@/lib/api/me-handlers";
import * as listings from "@/lib/api/listing-handlers";
import * as bookings from "@/lib/api/booking-handlers";

// Versioned REST API for native clients. Auth: `Authorization: Bearer <Supabase access token>`.
// All business rules live in lib/usecases + lib/services and are shared with the web app.

type Handler = (ctx: ApiCtx) => Promise<unknown>;
type Method = "GET" | "POST" | "PATCH" | "DELETE";

const ROUTES: [Method, string, Handler][] = [
  ["GET", "/health", async () => ({ ok: true, service: "rently-api", version: 1 })],
  ["POST", "/auth/signup", auth.signUp],
  ["POST", "/auth/login", auth.login],
  ["POST", "/auth/refresh", auth.refresh],
  ["POST", "/auth/otp", auth.sendEmailOtp],
  ["POST", "/auth/otp/verify", auth.verifyEmailOtp],
  ["POST", "/auth/recover", auth.recover],
  ["POST", "/auth/password/reset", auth.resetPassword],
  ["POST", "/auth/logout", auth.logout],

  ["GET", "/config", catalog.config],
  ["POST", "/location/resolve", catalog.resolveLocation],
  ["GET", "/products", catalog.listProducts],
  ["GET", "/products/:id", catalog.productDetail],
  ["GET", "/products/:id/similar", catalog.similarProducts],
  ["POST", "/products/:id/quote", catalog.quote],
  ["GET", "/users/:id", catalog.publicUser],

  ["GET", "/me", me.me],
  ["PATCH", "/me", me.updateMe],
  ["POST", "/me/phone/send", me.sendPhoneOtp],
  ["POST", "/me/phone/verify", me.verifyPhoneOtp],
  ["POST", "/me/identity", me.requestIdentity],
  ["POST", "/me/business", me.saveBusiness],
  ["POST", "/me/deletion", me.requestDeletion],
  ["GET", "/me/addresses", me.addresses],
  ["GET", "/dashboard", me.dashboard],
  ["GET", "/notifications", me.notifications],
  ["POST", "/notifications/read-all", me.readAllNotifications],
  ["POST", "/notifications/:id/read", me.readNotification],
  ["POST", "/uploads", me.upload],
  ["POST", "/reports", me.reportContent],

  ["GET", "/listings", listings.myListings],
  ["POST", "/listings", listings.createListing],
  ["GET", "/listings/:id", listings.getListing],
  ["PATCH", "/listings/:id", listings.updateListing],
  ["DELETE", "/listings/:id", listings.remove],
  ["POST", "/listings/:id/analyze", listings.analyze],
  ["POST", "/listings/:id/description", listings.describe],
  ["POST", "/listings/:id/submit", listings.submit],
  ["POST", "/listings/:id/pause", listings.pause],
  ["POST", "/listings/:id/blocks", listings.addBlock],
  ["DELETE", "/listings/:id/blocks/:blockId", listings.removeBlock],
  ["DELETE", "/listings/:id/media/:mediaId", listings.removeMedia],
  ["POST", "/listings/:id/renders", listings.render],
  ["POST", "/renders/:id/retry", listings.retryRender],

  ["GET", "/bookings", bookings.listBookings],
  ["POST", "/bookings", bookings.createBooking],
  ["GET", "/bookings/:id", bookings.bookingDetail],
  ["POST", "/bookings/:id/accept", bookings.accept],
  ["POST", "/bookings/:id/decline", bookings.decline],
  ["POST", "/bookings/:id/cancel", bookings.cancel],
  ["POST", "/bookings/:id/payment", bookings.startPayment],
  ["POST", "/bookings/:id/payment/sandbox", bookings.sandboxPay],
  ["POST", "/bookings/:id/payment/confirm", bookings.confirmPayment],
  ["POST", "/bookings/:id/handover", (c) => bookings.recordCondition(c, "handover")],
  ["POST", "/bookings/:id/return", (c) => bookings.recordCondition(c, "return")],
  ["POST", "/bookings/:id/complete", bookings.complete],
  ["POST", "/bookings/:id/claims", bookings.raiseClaim],
  ["POST", "/bookings/:id/appeal", bookings.appeal],
  ["POST", "/bookings/:id/reviews", bookings.review],
  ["GET", "/bookings/:id/messages", bookings.messages],
  ["POST", "/bookings/:id/messages", bookings.sendMessage],
  ["POST", "/claims/:id/respond", bookings.respondClaim],
  ["POST", "/claims/:id/withdraw", bookings.withdrawClaim],
];

function match(method: string, path: string): { handler: Handler; params: Record<string, string> } | null {
  const parts = path.split("/").filter(Boolean);
  for (const [m, pattern, handler] of ROUTES) {
    if (m !== method) continue;
    const pp = pattern.split("/").filter(Boolean);
    if (pp.length !== parts.length) continue;
    const params: Record<string, string> = {};
    if (pp.every((seg, i) => (seg.startsWith(":") ? ((params[seg.slice(1)] = decodeURIComponent(parts[i])), true) : seg === parts[i]))) return { handler, params };
  }
  return null;
}

async function dispatch(req: NextRequest, ctxParams: { params: Promise<{ path: string[] }> }) {
  try {
    const { path } = await ctxParams.params;
    const found = match(req.method, "/" + path.join("/"));
    if (!found) throw new ApiError(404, "Unknown endpoint.", "not_found");
    const token = bearerToken(req);
    const isMultipart = req.headers.get("content-type")?.includes("multipart/form-data");
    const ctx: ApiCtx = {
      req,
      params: found.params,
      query: req.nextUrl.searchParams,
      body: isMultipart || req.method === "GET" ? {} : await readJson(req),
      token,
      viewer: await viewerFromToken(token),
    };
    if (token && !ctx.viewer && !path[0]?.startsWith("auth")) throw new ApiError(401, "Your session has expired. Please sign in again.", "session_expired");
    return json(await found.handler(ctx));
  } catch (e) {
    return errorResponse(e);
  }
}

export const GET = dispatch;
export const POST = dispatch;
export const PATCH = dispatch;
export const DELETE = dispatch;
