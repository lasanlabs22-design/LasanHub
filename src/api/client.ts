import { getAuthToken } from "../lib/auth";
import { devLog } from "../lib/log";
import { API_URL } from "../config";
import type { Role } from "../data/roles";

const TIMEOUT_MS = 15000;

export type CreatorStatus = "pending" | "approved" | "rejected" | "paused";

export type CreatorProfile = {
  id: string;
  phone: string;
  role: Role;
  name: string;
  email: string | null;
  photo_url: string | null;
  instagram_id: string | null;
  followers: string | null;
  category: string | null;
  city: string | null;
  bio: string | null;
  rate_per_post: number | null;
  company_name: string | null;
  gst_number: string | null;
  services: string[] | null;
  other_service: string | null;
  portfolio_url: string | null;
  skills: string[] | null;
  rate_card: string | null;
  status: CreatorStatus;
  review_note: string | null;
  created_at: string;
};

export type CreatorRequest = {
  id: string;
  type: string;
  subject: string | null;
  message: string;
  status: string;
  created_at: string;
};

export class ApiError extends Error {
  /** HTTP status, or 0 when the server couldn't be reached */
  status: number;

  constructor(message: string, status = 0) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

/**
 * Called when the server rejects our token even after a fresh one —
 * the account was disabled or the session revoked. AuthContext signs
 * the person out rather than leaving them on empty screens.
 */
let onUnauthorized: (() => void) | null = null;

export function setUnauthorizedHandler(handler: (() => void) | null) {
  onUnauthorized = handler;
}

async function send(path: string, options: RequestInit, forceRefresh: boolean) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  const token = await getAuthToken(forceRefresh);

  try {
    return await fetch(`${API_URL}${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(options.headers || {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

async function request(path: string, options: RequestInit = {}) {
  let res: Response;

  try {
    res = await send(path, options, false);

    // An expired token is normal — get a fresh one and try once more
    if (res.status === 401) {
      res = await send(path, options, true);
    }
  } catch (err: any) {
    devLog("Network error:", err?.message);
    throw new ApiError("Couldn't reach our servers. Check your connection.");
  }

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    if (res.status === 401) onUnauthorized?.();
    throw new ApiError(data?.error || "Something went wrong.", res.status);
  }

  return data;
}

/** Their profile, or null if they haven't made one yet. Throws if the server can't be reached. */
export async function fetchMyProfile(): Promise<CreatorProfile | null> {
  const data = await request("/influencers/me");
  return data.influencer || null;
}

export async function saveProfile(payload: {
  role: string;
  name: string;
  email?: string;
  photoUrl?: string;
  city?: string;
  bio?: string;
  instagramId?: string;
  followers?: string;
  category?: string;
  ratePerPost?: number;
  companyName?: string;
  gstNumber?: string;
  services?: string[];
  otherService?: string;
  portfolioUrl?: string;
  skills?: string[];
  rateCard?: string;
}): Promise<void> {
  await request("/influencers", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function fetchMyRequests(): Promise<CreatorRequest[]> {
  const data = await request("/influencers/requests");
  return data.requests || [];
}

export async function sendRequest(payload: {
  type: string;
  subject?: string;
  message: string;
}): Promise<void> {
  await request("/influencers/requests", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export type JobStatus =
  | "offered"
  | "accepted"
  | "declined"
  | "in_progress"
  | "completed"
  | "withdrawn";

export type AssignedJob = {
  id: string;
  status: JobStatus;
  brief: string | null;
  decline_reason: string | null;
  partner_note: string | null;
  assigned_at: string;
  responded_at: string | null;
  completed_at: string | null;
  type: string;
  title: string | null;
  description: string | null;
  details: Record<string, any> | null;
  city: string | null;
  customer_name: string;
};

/** Work offered to this partner */
export async function fetchMyWork(): Promise<AssignedJob[]> {
  const data = await request("/influencers/work");
  return data.jobs || [];
}

/** Accept, decline, start or finish a job */
export async function updateJob(
  id: string,
  payload: {
    status: "accepted" | "declined" | "in_progress" | "completed";
    reason?: string;
    note?: string;
  },
): Promise<void> {
  await request(`/influencers/work/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

type UploadSignature = {
  cloudName: string;
  apiKey: string;
  folder: string;
  timestamp: string;
  signature: string;
};

/**
 * Uploads a photo and returns a public URL.
 *
 * Cloudinary only accepts uploads our backend has signed, and the
 * backend signs only for a verified number — so call this after the
 * phone is verified.
 *
 * XMLHttpRequest rather than fetch — React Native's fetch can't send
 * a file URI in FormData.
 */
export async function uploadPhoto(
  uri: string,
  kind: "photo" | "hoarding" = "photo",
): Promise<string> {
  // Already a web URL — Google sign-in photos arrive like this
  if (uri.startsWith("http")) return uri;

  const sig: UploadSignature = await request("/uploads/signature", {
    method: "POST",
    body: JSON.stringify({ kind }),
  });

  if (!sig?.signature) throw new ApiError("Could not upload the photo.");

  return new Promise((resolve, reject) => {
    const form = new FormData();

    form.append("file", {
      uri,
      type: "image/jpeg",
      name: "profile.jpg",
    } as any);

    form.append("api_key", sig.apiKey);
    form.append("timestamp", sig.timestamp);
    form.append("folder", sig.folder);
    form.append("signature", sig.signature);

    const xhr = new XMLHttpRequest();
    xhr.timeout = 60000;

    const fail = (message = "Could not upload the photo.") =>
      reject(new ApiError(message));

    xhr.onload = () => {
      if (xhr.status !== 200) {
        devLog("Cloudinary rejected the photo:", xhr.responseText);
        fail();
        return;
      }

      try {
        const data = JSON.parse(xhr.responseText);
        if (data?.secure_url) resolve(data.secure_url);
        else fail();
      } catch {
        fail();
      }
    };

    xhr.onerror = () =>
      fail("Could not upload the photo. Check your connection.");
    xhr.ontimeout = () =>
      fail("The upload took too long. Check your connection.");

    xhr.open(
      "POST",
      `https://api.cloudinary.com/v1_1/${sig.cloudName}/image/upload`,
    );
    xhr.send(form);
  });
}

/**
 * A hoarding a vendor listed. Same shape the console and Lasan Mart
 * read, plus the review fields. Lasan Mart only ever shows "live" ones,
 * so a vendor's listing stays off the app until the team approves it.
 */
export type HoardingStatus = "pending" | "live" | "hidden" | "rejected";

export type VendorHoarding = {
  id: string;
  title: string;
  media_type: string;
  city: string;
  area: string;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  width_ft: number | null;
  height_ft: number | null;
  illumination: string | null;
  facing: string | null;
  traffic: string | null;
  price_per_month: number | null;
  min_months: number | null;
  availability: "available" | "booked";
  /** YYYY-MM-DD */
  available_from: string | null;
  photos: string[];
  description: string | null;
  status: HoardingStatus;
  review_note: string | null;
  created_at: string;
  updated_at: string;
};

/** Same field names the console sends to /admin/hoardings */
export type HoardingInput = {
  title: string;
  mediaType: string;
  city: string;
  area: string;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  widthFt: number | null;
  heightFt: number | null;
  illumination: string | null;
  facing: string | null;
  traffic: string | null;
  pricePerMonth: number | null;
  minMonths: number | null;
  availability: "available" | "booked";
  availableFrom: string | null;
  description: string | null;
  photos: string[];
};

/** Everything this vendor has listed, whatever its review state */
export async function fetchMyHoardings(): Promise<VendorHoarding[]> {
  const data = await request("/influencers/hoardings");
  return data.hoardings || [];
}

/**
 * Adds a hoarding (send every field), or edits one. Editing details
 * sends it back to review; sending only availability fields doesn't.
 */
export async function saveHoarding(
  input: Partial<HoardingInput>,
  id?: string,
): Promise<VendorHoarding> {
  const data = await request(
    id
      ? `/influencers/hoardings/${encodeURIComponent(id)}`
      : "/influencers/hoardings",
    { method: id ? "PATCH" : "POST", body: JSON.stringify(input) },
  );
  return data.hoarding;
}

export async function deleteHoarding(id: string): Promise<void> {
  await request(`/influencers/hoardings/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export type PartnerNotification = {
  id: string;
  assignment_id: string | null;
  /** hoarding — one of a vendor's listings was approved or sent back */
  type: "work" | "profile" | "hoarding";
  title: string;
  body: string;
  read_at: string | null;
  created_at: string;
};

/** Everything this partner has been told */
export async function fetchNotifications(): Promise<{
  notifications: PartnerNotification[];
  unread: number;
}> {
  const data = await request("/influencers/notifications");
  return {
    notifications: data.notifications || [],
    unread: data.unread || 0,
  };
}

/** Just the badge number. Never throws — a failed badge isn't worth an error. */
export async function fetchUnreadCount(): Promise<number> {
  try {
    const data = await request("/influencers/notifications/count");
    return data.unread || 0;
  } catch {
    return 0;
  }
}

/** Mark one read, or all of them if no id is given */
export async function markNotificationsRead(id?: string): Promise<void> {
  try {
    await request("/influencers/notifications/read", {
      method: "POST",
      body: JSON.stringify({ id }),
    });
  } catch {
    // Not worth surfacing
  }
}

/**
 * Ties this phone to the signed-in partner so work offers and review
 * decisions arrive as notifications. True only when it was saved —
 * before a profile exists there is nothing to attach it to.
 */
export async function registerPushToken(token: string): Promise<boolean> {
  try {
    const data = await request("/influencers/push-token", {
      method: "POST",
      body: JSON.stringify({ token }),
    });
    return data?.success === true;
  } catch {
    // The in-app list still works without it
    return false;
  }
}

/** Called on sign-out, while the token still says who they are */
export async function unregisterPushToken(): Promise<void> {
  try {
    await request("/influencers/push-token", { method: "DELETE" });
  } catch {
    // Not worth blocking a sign-out over
  }
}
