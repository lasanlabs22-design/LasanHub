export type Role = "influencer" | "vendor" | "freelancer";

export const ROLES: {
  key: Role;
  label: string;
  tagline: string;
  icon: string;
  accent: string;
}[] = [
  {
    key: "influencer",
    label: "Influencer",
    tagline: "Instagram, YouTube, city pages",
    icon: "account-star-outline",
    accent: "#C13584",
  },
  {
    key: "vendor",
    label: "Vendor",
    tagline: "Hoardings, print, events, field teams",
    icon: "storefront-outline",
    accent: "#0EA97A",
  },
  {
    key: "freelancer",
    label: "Freelancer",
    tagline: "Photo, video, marketing, software development",
    icon: "laptop",
    accent: "#3A86FF",
  },
];

/**
 * These strings must match Lasan Mart's offline marketing labels
 * character for character. A request for "Hoardings" is matched
 * against vendors who ticked "Hoardings" — so this is a shared
 * vocabulary between the two apps, not a free choice.
 *
 * If you change a label in Lasan Mart's homeCategories.ts, change it
 * here too, and migrate any vendor rows holding the old wording.
 */
export const VENDOR_SERVICES = [
  "Hoardings",
  "Outdoor Ads",
  "LED Boards",
  "Transit Ads",
  "Print Media",
  "Event Marketing",
  "Local Engagement",
  "Direct Marketing",
  "Vehicle Branding",
  "Traditional Media",
  "Field Sales",
  "Telecalling",
  "Display Boards",
  "Exhibitions",
  "Corporate Events",
];

/**
 * The first thing a vendor picks. "Hoardings" vendors list each of
 * their sites in the app (the console approves them before Lasan Mart
 * shows them); "Other" keeps the original services form.
 *
 * Hoardings and Printing are stored as the matching VENDOR_SERVICES
 * label, so request matching in the console keeps working unchanged.
 */
export type VendorType = "hoardings" | "printing" | "other";

export const VENDOR_TYPES: {
  key: VendorType;
  label: string;
  tagline: string;
  icon: string;
  /** The VENDOR_SERVICES entry this type stands for */
  service?: string;
}[] = [
  {
    key: "hoardings",
    label: "Hoardings",
    tagline: "You own or manage hoarding sites",
    icon: "billboard",
    service: "Hoardings",
  },
  {
    key: "printing",
    label: "Printing",
    tagline: "Flex, vinyl, banners, brochures",
    icon: "printer-outline",
    service: "Print Media",
  },
  {
    key: "other",
    label: "Other",
    tagline: "Events, field teams, LED, transit and more",
    icon: "dots-horizontal-circle-outline",
  },
];

/** Works out the type of a saved vendor from their services */
export function vendorTypeOf(services: string[] | null | undefined): VendorType {
  const list = services || [];
  if (list.length === 1 && list[0] === "Hoardings") return "hoardings";
  if (list.length === 1 && list[0] === "Print Media") return "printing";
  return "other";
}

/** Kinds of hoarding — must match MEDIA_TYPES in the admin console */
export const HOARDING_MEDIA_TYPES = [
  "Billboard",
  "Unipole",
  "Gantry",
  "Bus Shelter",
  "LED Screen",
  "Pole Kiosk",
  "Wall Wrap",
  "Other",
];

/** Must match ILLUMINATION in the admin console */
export const HOARDING_LIGHTING = ["Front-lit", "Back-lit", "Non-lit", "Digital"];

/**
 * What a freelancer can offer. Must match freelancerServices in
 * Lasan Mart character for character — the admin console matches a
 * business's request to freelancers on this exact text.
 */
export const FREELANCER_SKILLS = [
  "Photography",
  "Videography",
  "Video Editing",
  "Digital Marketing",
  "Software Development",
];

/** For creators — what they post about */
export const CREATOR_CATEGORIES = [
  "Fashion",
  "Food",
  "Fitness",
  "Beauty",
  "Travel",
  "Comedy",
  "Tech",
  "Lifestyle",
  "City page",
  "Anchor",
  "Dance",
  "Other",
];

export const roleMeta = (role: Role) =>
  ROLES.find((r) => r.key === role) || ROLES[0];
