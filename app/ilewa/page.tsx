import type { Metadata } from "next";
import CameHome from "@/components/rinwa/CameHome";
import { connectDB } from "@/lib/mongodb";
import {
  FOUNDING_FILTER,
  HomecomingStory,
  WALL_SIZE,
  toPublicStory,
  type IHomecomingStory,
  type PublicStory,
} from "@/models/HomecomingStory";

const TITLE = "ILÉ WA by RÌNWÁ · Diaspora Homecoming Stories Archive";
const DESCRIPTION =
  "Honest stories from Africans in the diaspora who moved back to Nigeria and the continent. Real costs, culture shock and daily life. Share your story.";

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: { canonical: "/ilewa" },
  keywords: ["ILÉ WA", "ILE WA by RINWA", "diaspora homecoming", "moving back to Nigeria", "Japa", "returnee stories", "#ILEWAbyRINWA"],
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: "/ilewa",
    type: "website",
    images: [{ url: "/images/logo-home.png", alt: "ILÉ WA by RÌNWÁ diaspora homecoming archive, Entry 01" }],
  },
  twitter: { card: "summary", title: TITLE, description: DESCRIPTION },
};

// The wall changes when an admin features a story, and the founding-100
// counter when a story comes in; both revalidate this page. The timer is a
// backstop.
export const revalidate = 600;

async function loadArchive(): Promise<{ stories: PublicStory[]; claimed: number }> {
  try {
    await connectDB();
    const [docs, claimed] = await Promise.all([
      HomecomingStory.find({ featured: true, contentConsent: true })
        .sort({ featuredAt: -1, updatedAt: -1 })
        .limit(WALL_SIZE),
      HomecomingStory.countDocuments(FOUNDING_FILTER),
    ]);
    return { stories: docs.map((d: IHomecomingStory) => toPublicStory(d)), claimed };
  } catch (error) {
    // The form should still work if the archive can't load.
    console.error("Failed to load ILÉ WA archive:", error);
    return { stories: [], claimed: 0 };
  }
}

export default async function IlewaPage() {
  const { stories, claimed } = await loadArchive();
  return <CameHome stories={stories} claimed={claimed} />;
}
