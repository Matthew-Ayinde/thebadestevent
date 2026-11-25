"use client";

import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowDown, ArrowRight, ArrowUpRight, Plus } from "lucide-react";
import type { PublicStory } from "@/models/HomecomingStory";
import { FOUNDING_SPOTS, ILEWA } from "@/lib/ilewa";
import StoriesCarousel from "./StoriesCarousel";
import StoryForm from "./StoryForm";
import { RinwaStamp } from "./RinwaStamp";

const ACCENT = "#7dd3cf";
const GOLD = "#C9983F";
const SERIF = { fontFamily: "var(--font-serif)" };

// ─── /ilewa — ILÉ WA by RÌNWÁ ──────────────────────────────────────────────────
// The landing page for the homecoming archive. It has one job: turn people who
// find ILÉ WA on Instagram or Google into one of the first 100 contributors, so
// every section leads back to the story form further down the page. The RÌNWÁ
// leaf floats behind everything as a watermark and the Came Home seal turns
// slowly beside the hero; the same seal is stamped onto an entry on submit.

export default function CameHome({ stories, claimed }: { stories: PublicStory[]; claimed: number }) {
  const reduced = useReducedMotion();
  const formRef = useRef<HTMLDivElement>(null);
  const entryRef = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll();
  const watermarkY = useTransform(scrollYProgress, [0, 1], ["0%", reduced ? "0%" : "-18%"]);

  const scrollTo = (el: HTMLElement | null) => el?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  const toForm = () => scrollTo(formRef.current);

  return (
    <div className="relative min-h-screen overflow-x-clip">
      {/* Ground — one gradient spanning the whole page, covering the body's
          background, which repeats every screen height and leaves seams */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 z-0"
        style={{ background: "radial-gradient(ellipse 120% 1400px at 50% 0%, #0d2a2f 0%, #061619 55%, #030d0f 100%) #030d0f" }}
      />

      {/* Watermark — the leaf mark, huge and faint, drifting with the scroll */}
      <motion.div
        aria-hidden
        className="pointer-events-none fixed left-1/2 top-1/2 z-0 w-[min(120vw,980px)] -translate-x-1/2 -translate-y-1/2 select-none"
        style={{ y: watermarkY }}
      >
        <motion.div
          animate={reduced ? undefined : { rotate: [0, 2, 0, -2, 0], scale: [1, 1.02, 1] }}
          transition={reduced ? undefined : { duration: 30, repeat: Infinity, ease: "easeInOut" }}
          className="opacity-[0.035]"
        >
          <Image src="/images/logo-home.png" alt="" width={440} height={406} className="h-auto w-full" priority />
        </motion.div>
      </motion.div>

      <div className="relative z-10">
        {/* 1 · Hero */}
        <header className="relative mx-auto max-w-6xl px-4 pb-16 pt-10 sm:px-6 sm:pb-24 sm:pt-14">
          <Link href="/" className="inline-flex items-center gap-3 opacity-90 transition-opacity hover:opacity-100">
            <Image src="/images/logo-home.png" alt="RÌNWÁ" width={34} height={31} />
            <span className="font-serif text-lg tracking-wide text-white/90" style={SERIF}>RÌNWÁ</span>
          </Link>

          <div className="relative mt-16 sm:mt-24">
            {/* The floating seal */}
            <motion.div
              aria-hidden
              className="pointer-events-none absolute -right-10 -top-16 hidden sm:block lg:-right-4 lg:-top-10"
              initial={{ opacity: 0, scale: 0.85 }}
              animate={{ opacity: 0.22, scale: 1, y: reduced ? 0 : [0, -12, 0] }}
              transition={{ opacity: { duration: 1.2 }, scale: { duration: 1.2 }, y: { duration: 8, repeat: Infinity, ease: "easeInOut" } }}
            >
              <motion.div
                animate={reduced ? undefined : { rotate: 360 }}
                transition={reduced ? undefined : { duration: 120, repeat: Infinity, ease: "linear" }}
              >
                <RinwaStamp size={300} color={ACCENT} />
              </motion.div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: reduced ? 0 : 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
              className="relative max-w-3xl"
            >
              <p className="mb-6 text-[0.62rem] uppercase tracking-[0.5em]" style={{ color: `${ACCENT}b3` }}>
                Ìlé wa · Our Home · A diaspora homecoming archive
              </p>
              <h1 className="font-serif text-[clamp(3rem,9vw,6.25rem)] leading-[0.92] tracking-tight text-white" style={SERIF}>
                ILÉ WA <span className="whitespace-nowrap" style={{ color: ACCENT }}>by RÌNWÁ</span>
              </h1>
              <p className="mt-7 max-w-2xl font-serif text-[clamp(1.35rem,3vw,1.9rem)] leading-snug text-white/85" style={SERIF}>
                What coming home really looks like, told by the people who did it.
              </p>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-white/55 sm:text-lg">
                ILÉ WA means &ldquo;Our Home&rdquo; in Yoruba. It is an archive of honest stories from Africans in the
                diaspora who moved back to Nigeria and the continent, written for everyone still figuring it out.
              </p>
              <div className="mt-10 flex flex-wrap items-center gap-4">
                <PrimaryButton onClick={toForm} icon={<ArrowDown size={14} className="transition-transform group-hover:translate-y-0.5" />}>
                  Share your homecoming story
                </PrimaryButton>
                <button
                  type="button" onClick={() => scrollTo(entryRef.current)}
                  className="inline-flex items-center gap-2 px-2 py-3.5 text-xs font-semibold uppercase tracking-[0.26em] text-white/65 underline-offset-8 transition-colors hover:text-white hover:underline"
                >
                  Read Entry 01
                </button>
              </div>
            </motion.div>
          </div>
        </header>

        {/* 2 · Why ILÉ WA exists */}
        <Section label="Why ILÉ WA exists">
          <div className="grid gap-10 md:grid-cols-[1fr_1.15fr] md:gap-16">
            <h2 className="font-serif text-[clamp(2rem,4.6vw,3.1rem)] leading-[1.05] tracking-tight text-white" style={SERIF}>
              Everyone has an opinion about moving back.
            </h2>
            <div className="space-y-5 text-[1.02rem] leading-relaxed text-white/60">
              <p>
                Very few people tell you what it actually costs, what nobody warned them about, or what made them stay.
              </p>
              <p>
                ILÉ WA collects those answers. The planning. The real numbers. The culture shock in both directions.
                The ordinary days. Not a highlight reel and not a warning. Just what happened.
              </p>
              <p className="text-white/85">
                If you are weighing Japada, these are the people who can tell you what it is like on the other side.
              </p>
            </div>
          </div>
        </Section>

        {/* 3 · Entry 01 */}
        <section ref={entryRef} aria-labelledby="entry-01" className="mx-auto max-w-6xl scroll-mt-8 px-4 pb-24 sm:px-6">
          <article className="relative overflow-hidden rounded-xl border border-white/10 bg-[#030f12]/80 p-7 sm:p-12">
            <RinwaStamp size={190} color={ACCENT} worn label="Came Home" className="pointer-events-none absolute -bottom-10 -right-8 -rotate-12 opacity-[0.12]" />
            <p className="font-mono text-[0.68rem] uppercase tracking-[0.3em]" style={{ color: GOLD }}>Entry 01 · {ILEWA.hashtag}</p>
            <h2 id="entry-01" className="mt-5 max-w-2xl font-serif text-[clamp(2.1rem,5.2vw,3.6rem)] leading-[1.02] tracking-tight text-white" style={SERIF}>
              &ldquo;I didn&rsquo;t plan to move back.&rdquo;
            </h2>
            <div className="relative mt-8 max-w-2xl space-y-5 text-[1.02rem] leading-relaxed text-white/65">
              <p className="font-serif text-[1.4rem] leading-snug text-white/90" style={SERIF}>
                I came to Lagos for a one-month birthday trip. That was over nine months ago.
              </p>
              <p>
                I&rsquo;m Badé, founder of RÌNWÁ Hospitality &amp; Experiences. I lived in Ottawa from 2012 and built a
                life there. Then I said &ldquo;I&rsquo;m just exploring,&rdquo; and Lagos had other ideas.
              </p>
            </div>
            <a
              href={ILEWA.entry01Url} target="_blank" rel="noopener noreferrer"
              className="group relative mt-9 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.24em] transition-opacity hover:opacity-80"
              style={{ color: ACCENT }}
            >
              Read the full entry on Instagram
              <ArrowUpRight size={15} className="transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
            </a>
          </article>
        </section>

        {/* 4 · Who this is for */}
        <Section label="Who this is for">
          <div className="grid gap-5 md:grid-cols-2">
            <ListCard
              title="Read the archive if you are"
              items={[
                "Thinking about moving back and want the real picture before you decide",
                "Visiting for December and quietly wondering “what if”",
                "Already home and want to know you are not the only one",
              ]}
            />
            <ListCard
              accent
              title="Share your story if you"
              items={[
                "Moved back to Nigeria or another African country within the last five years",
                "Lived abroad long enough to call it home",
                "Are willing to be honest about the good and the hard parts",
              ]}
            />
          </div>
        </Section>

        {/* From the archive — only once there are stories to show */}
        {stories.length > 0 && (
          <Section label="From the archive" title="The founding entries">
            <StoriesCarousel stories={stories} onShare={toForm} />
          </Section>
        )}

        {/* 5 · The first 100 */}
        <FoundingHundred claimed={claimed} onClaim={toForm} />

        {/* 6 · How it works */}
        <Section label="How it works">
          <ol className="grid gap-px overflow-hidden rounded-xl border border-white/10 bg-white/10 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { t: "Fill in the form.", d: "About 15 minutes. Answer the questions that matter to your story and skip the rest." },
              { t: "We get in touch.", d: `The RÌNWÁ team reviews your submission and follows up within ${ILEWA.replyWithin}, sometimes for a short voice or video conversation.` },
              { t: "You approve it.", d: "You see your entry before it goes live. You choose whether to use your name, your first name only, or stay anonymous." },
              { t: "It goes live.", d: `Your entry is published on Instagram and here under ${ILEWA.hashtag}.` },
            ].map((s, i) => (
              <li key={s.t} className="bg-[#041316] p-6 sm:p-7">
                <span className="font-mono text-[0.7rem] tracking-[0.2em]" style={{ color: GOLD }}>0{i + 1}</span>
                <p className="mt-4 font-serif text-2xl leading-tight text-white" style={SERIF}>{s.t}</p>
                <p className="mt-3 text-[0.92rem] leading-relaxed text-white/55">{s.d}</p>
              </li>
            ))}
          </ol>
        </Section>

        {/* The story form */}
        <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 sm:px-6" aria-hidden>
          <div className="h-px flex-1 bg-white/10" />
          <RinwaStamp size={34} color={ACCENT} className="opacity-40" />
          <div className="h-px flex-1 bg-white/10" />
        </div>

        <section id="share" aria-labelledby="share-heading" className="mx-auto max-w-2xl scroll-mt-8 px-4 pb-28 pt-20 sm:px-6">
          <div className="mb-12 text-center">
            <p className="mb-4 text-[0.6rem] uppercase tracking-[0.45em]" style={{ color: `${ACCENT}b3` }}>ILÉ WA by RÌNWÁ</p>
            <h2 id="share-heading" className="font-serif text-[clamp(2.1rem,5.5vw,3.4rem)] leading-[1.02] tracking-tight text-white" style={SERIF}>
              Share your homecoming story
            </h2>
            <p className="mx-auto mt-5 max-w-lg text-[0.95rem] leading-relaxed text-white/55">
              Thank you for being here. This takes about 15 minutes. Only the questions marked{" "}
              <span style={{ color: ACCENT }}>*</span> are required. Answer the rest if they matter to your story.
              Short answers are fine. Honest answers are better. You will see your entry before anything is published.
            </p>
          </div>
          <StoryForm ref={formRef} />
        </section>

        {/* 7 · FAQ */}
        <Section label="Questions" title="Before you share">
          <div className="divide-y divide-white/10 border-y border-white/10">
            <Faq q="Do I have to be a public figure or have a big following?">
              No. The archive is about honest experience, not reach.
            </Faq>
            <Faq q="Can I stay anonymous?">
              Yes. You choose how you are credited, and you approve your entry before it is published.
            </Faq>
            <Faq q="Does it cost anything?">No. Sharing your story is free.</Faq>
            <Faq q="I moved back more than five years ago. Can I still share?">
              The founding 100 focuses on the last five years, so the stories reflect today&rsquo;s Nigeria. Send us a
              note anyway at <a href={`mailto:${ILEWA.email}`} className="text-white/85 underline underline-offset-4">{ILEWA.email}</a>.
            </Faq>
            <Faq q="I'm not in Nigeria. Does my story count?">
              Yes. ILÉ WA covers anyone who moved back to Nigeria or the continent.
            </Faq>
            <Faq q="I'm planning to move back. Can RÌNWÁ help?">
              Yes. RÌNWÁ runs homecoming experiences and upcoming cohorts for people exploring a move.{" "}
              <a href={ILEWA.bookingUrl} target="_blank" rel="noopener noreferrer" className="text-white/85 underline underline-offset-4">
                Book a homecoming conversation
              </a>
              .
            </Faq>
          </div>
        </Section>

        {/* 8 · Closing band */}
        <section aria-labelledby="closing-heading" className="border-t border-white/10 bg-[#020a0c]/70">
          <div className="mx-auto max-w-4xl px-4 py-24 text-center sm:px-6 sm:py-32">
            <RinwaStamp size={72} color={GOLD} className="mx-auto mb-10 opacity-60" />
            <h2 id="closing-heading" className="font-serif text-[clamp(2.4rem,6.5vw,4.4rem)] leading-[1] tracking-tight text-white" style={SERIF}>
              Your story is someone else&rsquo;s map.
            </h2>
            <p className="mx-auto mt-6 max-w-xl text-[1.05rem] leading-relaxed text-white/60">
              Somebody is sitting in Toronto, London or Houston right now, trying to decide. Tell them what you know.
            </p>
            <div className="mt-10 flex justify-center">
              <PrimaryButton onClick={toForm} icon={<ArrowRight size={14} className="transition-transform group-hover:translate-x-1" />}>
                Share your homecoming story
              </PrimaryButton>
            </div>
          </div>
          <p className="border-t border-white/10 px-4 py-8 text-center text-[0.8rem] leading-relaxed text-white/45">
            Follow the archive on Instagram{" "}
            <a href={ILEWA.instagramUrl} target="_blank" rel="noopener noreferrer" className="text-white/75 hover:text-white">{ILEWA.instagramHandle}</a>
            <span className="mx-2.5 opacity-50">·</span>{ILEWA.hashtag}
            <span className="mx-2.5 opacity-50">·</span>
            <a href={`mailto:${ILEWA.email}`} className="text-white/75 hover:text-white">{ILEWA.email}</a>
          </p>
        </section>
      </div>
    </div>
  );
}

// ─── Pieces ────────────────────────────────────────────────────────────────────

function PrimaryButton({ onClick, icon, children }: { onClick: () => void; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <button
      type="button" onClick={onClick}
      className="group inline-flex items-center gap-3 rounded-full border px-7 py-3.5 text-xs font-semibold uppercase tracking-[0.26em] transition-colors hover:bg-[#7dd3cf26]"
      style={{ borderColor: `${ACCENT}59`, background: `${ACCENT}14`, color: ACCENT }}
    >
      {children}
      {icon}
    </button>
  );
}

function Section({ label, title, children }: { label: string; title?: string; children: React.ReactNode }) {
  return (
    <section aria-label={title ?? label} className="mx-auto max-w-6xl px-4 pb-24 sm:px-6">
      <div className="mb-8">
        <p className="text-[0.6rem] uppercase tracking-[0.38em] text-white/40">{label}</p>
        {title && (
          <h2 className="mt-3 font-serif text-[clamp(1.8rem,4vw,2.6rem)] leading-tight text-white" style={SERIF}>{title}</h2>
        )}
      </div>
      {children}
    </section>
  );
}

function ListCard({ title, items, accent }: { title: string; items: string[]; accent?: boolean }) {
  return (
    <div
      className="rounded-xl border p-7 sm:p-9"
      style={accent ? { borderColor: `${ACCENT}40`, background: `${ACCENT}0d` } : { borderColor: "rgba(255,255,255,0.1)", background: "rgba(3,15,18,0.8)" }}
    >
      <h3 className="font-serif text-[1.7rem] leading-tight text-white" style={SERIF}>{title}</h3>
      <ul className="mt-6 space-y-4">
        {items.map(item => (
          <li key={item} className="flex gap-3.5 text-[0.98rem] leading-relaxed text-white/65">
            <span aria-hidden className="mt-[0.6em] h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: accent ? ACCENT : GOLD }} />
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}

function FoundingHundred({ claimed, onClaim }: { claimed: number; onClaim: () => void }) {
  const reduced = useReducedMotion();
  const shown = Math.min(claimed, FOUNDING_SPOTS);
  const full = claimed >= FOUNDING_SPOTS;
  const width = `${(shown / FOUNDING_SPOTS) * 100}%`;
  return (
    <section aria-labelledby="first-100" className="mx-auto max-w-6xl px-4 pb-24 sm:px-6">
      <div className="relative overflow-hidden rounded-xl border p-7 sm:p-12" style={{ borderColor: `${GOLD}40`, background: `linear-gradient(135deg, ${GOLD}14, transparent 60%)` }}>
        <div className="grid gap-10 md:grid-cols-[1.2fr_1fr] md:items-end">
          <div>
            <p className="text-[0.6rem] uppercase tracking-[0.38em]" style={{ color: GOLD }}>The first 100</p>
            <h2 id="first-100" className="mt-4 font-serif text-[clamp(2rem,4.8vw,3.2rem)] leading-[1.05] tracking-tight text-white" style={SERIF}>
              We are opening the archive with 100 founding stories.
            </h2>
            <p className="mt-5 max-w-xl text-[1rem] leading-relaxed text-white/60">
              The first 100 returnees who share their journey become ILÉ WA&rsquo;s founding contributors. Your story
              gets published as a numbered entry and becomes part of the record that the next wave of returnees reads
              before they make the move.
            </p>
          </div>
          <div>
            <p className="font-serif text-white" style={SERIF}>
              <span className="text-[clamp(3.4rem,8vw,5rem)] leading-none tabular-nums">{shown}</span>
              <span className="ml-2 text-2xl text-white/50">of {FOUNDING_SPOTS}</span>
            </p>
            <p className="mt-2 text-[0.72rem] uppercase tracking-[0.28em] text-white/50">
              {full ? "All founding spots claimed" : "spots claimed"}
            </p>
            <div
              className="mt-5 h-1.5 overflow-hidden rounded-full bg-white/10"
              role="progressbar" aria-valuemin={0} aria-valuemax={FOUNDING_SPOTS} aria-valuenow={shown}
              aria-label="Founding spots claimed"
            >
              <motion.div
                className="h-full rounded-full"
                style={{ background: GOLD }}
                initial={{ width: reduced ? width : "0%" }}
                whileInView={{ width }}
                viewport={{ once: true }}
                transition={{ duration: 1.4, ease: [0.16, 1, 0.3, 1] }}
              />
            </div>
            <button
              type="button" onClick={onClaim}
              className="group mt-8 inline-flex items-center gap-3 rounded-full px-7 py-3.5 text-xs font-semibold uppercase tracking-[0.26em] transition-[filter] hover:[filter:brightness(1.1)]"
              style={{ background: GOLD, color: "#1a1207" }}
            >
              {full ? "Share your story" : "Claim your spot"}
              <ArrowRight size={14} className="transition-transform group-hover:translate-x-1" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

function Faq({ q, children }: { q: string; children: React.ReactNode }) {
  return (
    <details className="group py-5">
      <summary className="flex cursor-pointer list-none items-start justify-between gap-6 text-left [&::-webkit-details-marker]:hidden">
        <span className="font-serif text-[1.35rem] leading-snug text-white/90" style={SERIF}>{q}</span>
        <Plus size={18} className="mt-1.5 shrink-0 text-white/50 transition-transform group-open:rotate-45" />
      </summary>
      <p className="mt-3 max-w-2xl text-[0.98rem] leading-relaxed text-white/60">{children}</p>
    </details>
  );
}
