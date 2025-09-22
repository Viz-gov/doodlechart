const ROOT_URL = process.env.NEXT_PUBLIC_URL || process.env.VERCEL_URL;

/**
 * MiniApp configuration object. Must follow the Farcaster MiniApp specification.
 *
 * @see {@link https://miniapps.farcaster.xyz/docs/guides/publishing}
 */
export const minikitConfig = {
  accountAssociation: {
    header: "eyJmaWQiOjEwMDk4MDUsInR5cGUiOiJjdXN0b2R5Iiwia2V5IjoiMHgzMzM2MzZFOTkxMDNkNDQ4QmJDRWNEMTZFYmVDYjRjYTc3OGVlMDUyIn0",
    payload: "eyJkb21haW4iOiJkb29kbGVjaGFydC52ZXJjZWwuYXBwIn0",
    signature: "MHg5NzVlODJiN2FjN2RkNzU5MzFhZjQ2ZDcxMmRmOWQzNGJjOTYzNjA5NDRkYWI1ZjBiYWE2ODBlZDNmYTFiNDViNGQ0NDBlODIyNzIxM2U0ZGNlOWZjNGJmYmVjMjE3M2Y2YzQ2N2JmNTQ0OTJhYmY3MTA0OTkyNWI1NzNhMzlhNTFi",
  },
  frame: {
    version: "1",
    name: "doodlechart",
    subtitle: "",
    description: "",
    screenshotUrls: [],
    iconUrl: `${ROOT_URL}/icon.png`,
    splashImageUrl: `${ROOT_URL}/splash.png`,
    splashBackgroundColor: "#000000",
    homeUrl: ROOT_URL,
    webhookUrl: `${ROOT_URL}/api/webhook`,
    primaryCategory: "utility",
    tags: [],
    heroImageUrl: `${ROOT_URL}/hero.png`,
    tagline: "",
    ogTitle: "",
    ogDescription: "",
    ogImageUrl: `${ROOT_URL}/hero.png`,
  },
} as const;
