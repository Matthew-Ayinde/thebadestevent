"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { forwardRef, useEffect, useRef, useState } from "react";
import Link from "next/link";
import toast, { Toaster } from "react-hot-toast";
import { ArrowRight, Check, ChevronLeft, ChevronRight, ImagePlus, Instagram, X } from "lucide-react";
import { Area, Field, QuestionBlock, SegButtons, inputCls } from "./questionnaire-ui";
import { RinwaStamp } from "./RinwaStamp";
import { useFormAnalytics } from "@/lib/analytics/use-form-analytics";
import {
  AGE_OPTIONS,
  CONVERSATION_OPTIONS,
  CREDIT_OPTIONS,
  FOUNDING_SPOTS,
  HEARD_FROM_OPTIONS,
  ILEWA,
  MOVED_WITH_OPTIONS,
  PLANNED_OPTIONS,
  creditName,
} from "@/lib/ilewa";

// Brand palette. Gold is 2.2:1 on paper, so it is for rules and on dark
// backgrounds only, never for text on the form.
const PAPER = "#F3EDE0";
const RUST = "#8C4423";
const TEAL = "#2E6B66";
const GOLD = "#C9983F";
const TEXT = "#22302f";
const INK = TEAL;

const FORM_THEME = {
  "--accent": TEAL,
  "--accent-ink": PAPER,
  "--q-text": TEXT,
  "--q-muted": `${TEXT}c4`,
  "--q-faint": `${TEXT}8c`,
  "--q-line": `${TEXT}33`,
  "--q-fill": "#fbf8f1",
} as React.CSSProperties;

// ─── Types & options ───────────────────────────────────────────────────────────

interface FormData {
  name: string;
  email: string;
  whatsapp: string;
  instagram: string;
  creditAs: string;
  ageRange: string;
  work: string;
  movedFrom: string;
  yearsAbroad: string;
  movedTo: string;
  monthReturned: string;
  yearReturned: string;
  movedWith: string;
  planned: string;
  whyHome: string;
  planning: string;
  surprised: string;
  cost: string;
  hardestAdjustment: string;
  ordinaryDay: string;
  miss: string;
  whyStayed: string;
  wishToldBefore: string;
  advice: string;
  conversation: string;
  wantsUpdates: boolean;
  heardFrom: string;
  consentTrue: boolean;
  consentPublish: boolean;
  consentRemoval: boolean;
  consentContact: boolean;
}

const BLANK: FormData = {
  name: "", email: "", whatsapp: "", instagram: "", creditAs: "", ageRange: "", work: "",
  movedFrom: "", yearsAbroad: "", movedTo: "", monthReturned: "", yearReturned: "", movedWith: "", planned: "",
  whyHome: "", planning: "", surprised: "", cost: "", hardestAdjustment: "", ordinaryDay: "", miss: "",
  whyStayed: "", wishToldBefore: "", advice: "",
  conversation: "", wantsUpdates: false, heardFrom: "",
  consentTrue: false, consentPublish: false, consentRemoval: false, consentContact: false,
};

// Answers are kept in the browser as people go: the form takes ~15 minutes
// and a closed tab shouldn't cost anyone their story. Photos aren't kept.
const DRAFT_KEY = "ilewa-story-draft-v1";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const THIS_YEAR = new Date().getFullYear();
const YEARS = Array.from({ length: THIS_YEAR - 1960 + 1 }, (_, i) => String(THIS_YEAR - i));

const STEPS = [
  { tag: "01 — About you",       title: "First, a little about you",   desc: "Who you are and how you'd like to be credited." },
  { tag: "02 — Your journey",    title: "Where you came from",         desc: "The facts of the move: where, when and with whom." },
  { tag: "03 — Your story",      title: "Now, tell us how it went",    desc: "Answer the questions that matter to your story and skip the rest. Short answers are fine. Honest answers are better." },
  { tag: "04 — Photos & next steps", title: "Almost done",             desc: "A few photos if you like, and how we take it from here." },
];
const TOTAL = STEPS.length;

const CONSENTS: { field: "consentTrue" | "consentPublish" | "consentRemoval" | "consentContact"; text: React.ReactNode }[] = [
  { field: "consentTrue", text: "I confirm this story is my own and true to my experience." },
  {
    field: "consentPublish",
    text: "I give RÌNWÁ Hospitality & Experiences permission to edit my story for length and clarity and to publish it on Instagram, the RÌNWÁ website and related channels, after I approve the final version.",
  },
  {
    field: "consentRemoval",
    text: <>I understand I can ask for my entry to be removed at any time by emailing <a href={`mailto:${ILEWA.email}`} className="underline underline-offset-4">{ILEWA.email}</a>.</>,
  },
  { field: "consentContact", text: "I agree that RÌNWÁ can contact me about my submission." },
];

// Photos are resized in the browser before upload: phone shots are often
// 5–12 MB, and all three together must fit in one ~4.5 MB request.
const MAX_PHOTOS = 3;
const MAX_EDGE = 1400;
const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
const MAX_TOTAL_BYTES = 4.2 * 1024 * 1024;
const SENDABLE_TYPES = ["image/jpeg", "image/png", "image/webp"];

async function shrinkPhoto(file: File): Promise<File> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/jpeg", 0.82));
    if (!blob) throw new Error("encode failed");
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    // The browser couldn't decode it (e.g. HEIC outside Safari) — send it as-is if the server can take it.
    if (SENDABLE_TYPES.includes(file.type) && file.size <= MAX_UPLOAD_BYTES) return file;
    throw new Error("We couldn't read that photo. Please try a JPG or PNG.");
  }
}

interface Photo { file: File; url: string }

interface Stamped {
  displayName: string;
  movedFrom: string;
  movedTo: string;
  when: string;
  contributorNo: number | null;
  photo: string | null;
}

/** Whether anything in the form has been filled in or ticked. */
function hasAnswers(d: Partial<FormData> | undefined): boolean {
  if (!d) return false;
  return (Object.keys(BLANK) as (keyof FormData)[]).some(k => {
    const v = d[k];
    return typeof v === "string" ? v.trim() !== "" : v === true;
  });
}

const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());

// ─── Main ──────────────────────────────────────────────────────────────────────

const StoryForm = forwardRef<HTMLDivElement>(function StoryForm(_, ref) {
  const reduced = useReducedMotion();
  const [step, setStep] = useState(1);
  const [data, setData] = useState<FormData>(BLANK);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [stamped, setStamped] = useState<Stamped | null>(null);
  const [restored, setRestored] = useState(false);
  const { trackError, trackSubmitError } = useFormAnalytics("feedback", stamped ? TOTAL + 1 : step, TOTAL);
  const topRef = useRef<HTMLDivElement>(null);
  const photosRef = useRef(photos);
  photosRef.current = photos;

  // Restore a saved draft once, then keep saving as they type. Only a form
  // with something filled in counts as a draft; an untouched one is never
  // stored, so a plain reload doesn't greet anyone.
  useEffect(() => {
    try {
      const saved = localStorage.getItem(DRAFT_KEY);
      const draft = saved ? JSON.parse(saved) : null;
      if (draft && hasAnswers(draft.data)) {
        setData({ ...BLANK, ...draft.data });
        if (draft.step >= 1 && draft.step <= TOTAL) setStep(draft.step);
        // The id keeps it to one toast if the effect runs twice in development.
        toast.success("Welcome back. We kept your answers.", { id: "ilewa-draft-restored" });
      } else if (saved) {
        localStorage.removeItem(DRAFT_KEY);
      }
    } catch { /* a bad draft just means a fresh form */ }
    setRestored(true);
  }, []);

  useEffect(() => {
    if (!restored || stamped) return;
    try {
      if (hasAnswers(data)) localStorage.setItem(DRAFT_KEY, JSON.stringify({ data, step }));
      else localStorage.removeItem(DRAFT_KEY);
    } catch { /* storage full or blocked */ }
  }, [data, step, restored, stamped]);

  useEffect(() => () => photosRef.current.forEach(p => URL.revokeObjectURL(p.url)), []);

  function set<K extends keyof FormData>(field: K, value: FormData[K]) {
    setData(prev => ({ ...prev, [field]: value }));
  }

  function validate(s: number): string | null {
    const now = new Date();
    switch (s) {
      case 1:
        if (!data.name.trim()) return "Please enter your full name.";
        if (!isEmail(data.email)) return "Please enter a valid email address.";
        if (!data.creditAs) return "Let us know how you'd like to be credited.";
        return null;
      case 2:
        if (!data.movedFrom.trim()) return "Please tell us where you lived before moving back.";
        if (!data.yearsAbroad.trim()) return "Please tell us how many years you lived abroad.";
        if (!data.movedTo.trim()) return "Please tell us where you moved back to.";
        if (!data.monthReturned || !data.yearReturned) return "Please choose the month and year you moved back.";
        if (Number(data.yearReturned) === now.getFullYear() && Number(data.monthReturned) > now.getMonth() + 1)
          return "Please choose a month that has already passed.";
        return null;
      case 3:
        if (!data.whyHome.trim()) return "Please tell us what made you decide to come home.";
        if (!data.surprised.trim()) return "Please tell us what surprised you most in your first three months.";
        if (!data.whyStayed.trim()) return "Please tell us what made you stay.";
        if (!data.wishToldBefore.trim()) return "Please share one thing you wish someone had told you.";
        return null;
      case 4:
        if (!data.conversation) return "Let us know if you're open to a short conversation.";
        if (!CONSENTS.every(c => data[c.field])) return "Please tick each of the consent boxes to send your story.";
        return null;
      default: return null;
    }
  }

  function scrollToTop() {
    requestAnimationFrame(() => topRef.current?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" }));
  }

  function next() {
    const error = validate(step);
    if (error) { toast.error(error); trackError(step, error); return; }
    setStep(s => s + 1);
    scrollToTop();
  }

  function back() {
    setStep(s => s - 1);
    scrollToTop();
  }

  async function addPhotos(files: FileList | File[] | undefined | null) {
    const list = Array.from(files ?? []);
    if (!list.length) return;
    const room = MAX_PHOTOS - photos.length;
    if (room <= 0) { toast.error(`You can add up to ${MAX_PHOTOS} photos.`); return; }
    if (list.length > room) toast(`Only the first ${room} will be added; the limit is ${MAX_PHOTOS}.`);
    const added: Photo[] = [];
    for (const file of list.slice(0, room)) {
      if (!file.type.startsWith("image/") && !/\.(heic|heif)$/i.test(file.name)) {
        toast.error(`${file.name} isn't an image.`);
        continue;
      }
      try {
        const small = await shrinkPhoto(file);
        added.push({ file: small, url: URL.createObjectURL(small) });
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "We couldn't use that photo.");
      }
    }
    const total = [...photos, ...added].reduce((n, p) => n + p.file.size, 0);
    if (total > MAX_TOTAL_BYTES) {
      added.forEach(p => URL.revokeObjectURL(p.url));
      toast.error("Those photos are too large together. Please choose fewer or smaller ones.");
      return;
    }
    setPhotos(prev => [...prev, ...added]);
  }

  function removePhoto(i: number) {
    setPhotos(prev => {
      URL.revokeObjectURL(prev[i].url);
      return prev.filter((_, j) => j !== i);
    });
  }

  async function submit() {
    const error = validate(step);
    if (error) { toast.error(error); trackError(step, error); return; }
    try {
      setSubmitting(true);
      const body = new FormData();
      body.append("data", JSON.stringify(data));
      photos.forEach(p => body.append("photos", p.file));

      const res = await fetch("/api/ilewa", { method: "POST", body });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Submission failed");

      try { localStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ }
      setStamped({
        displayName: creditName({ creditAs: data.creditAs, name: data.name }),
        movedFrom: data.movedFrom.trim(),
        movedTo: data.movedTo.trim(),
        when: `${MONTHS[Number(data.monthReturned) - 1]} ${data.yearReturned}`,
        contributorNo: typeof json.contributorNo === "number" ? json.contributorNo : null,
        photo: photos[0]?.url ?? null,
      });
      scrollToTop();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Something went wrong. Please try again.";
      toast.error(message);
      trackSubmitError(message);
    } finally {
      setSubmitting(false);
    }
  }

  const meta = STEPS[step - 1];

  return (
    <div ref={ref} style={FORM_THEME} className="scroll-mt-8">
      <Toaster position="top-center" toastOptions={{ style: { background: PAPER, color: TEXT, border: `1px solid ${RUST}66` } }} />
      <div ref={topRef} className="scroll-mt-24" />

      <AnimatePresence mode="wait" initial={false}>
        {stamped ? (
          <motion.div key="stamped" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4 }}>
            <StampedEntry entry={stamped} />
          </motion.div>
        ) : (
          <motion.div
            key={`step-${step}`}
            initial={{ opacity: 0, y: reduced ? 0 : 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: reduced ? 0 : -14 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className="rounded-lg p-6 shadow-[0_40px_90px_-30px_rgba(0,0,0,0.85)] sm:p-9"
            style={{ background: PAPER }}
          >
            {/* Step header */}
            <div className="mb-5 flex items-center justify-between gap-4">
              <p className="text-[0.6rem] uppercase tracking-[0.38em]" style={{ color: RUST }}>{meta.tag}</p>
              <p className="shrink-0 text-[0.6rem] uppercase tracking-[0.3em] text-[#22302f]/75">Step {step} of {TOTAL}</p>
            </div>
            <div className="mb-3 flex gap-1.5" aria-hidden>
              {STEPS.map((_, i) => (
                <div key={i} className="h-[2px] flex-1 rounded-full transition-colors duration-500" style={{ background: i < step ? GOLD : `${TEXT}1f` }} />
              ))}
            </div>
            <div className="mb-8 mt-7">
              <h3 className="font-serif text-[clamp(1.7rem,4.5vw,2.6rem)] leading-[1.1] tracking-tight text-[#22302f]" style={{ fontFamily: "var(--font-serif)" }}>
                {meta.title}
              </h3>
              <p className="mt-3 text-[0.9rem] leading-relaxed text-[#22302f]/75">{meta.desc}</p>
            </div>

            <div className="border-t pt-7" style={{ borderColor: `${TEXT}33` }}>
              {step === 1 && <StepAboutYou data={data} set={set} />}
              {step === 2 && <StepJourney data={data} set={set} />}
              {step === 3 && <StepStory data={data} set={set} />}
              {step === 4 && <StepNext data={data} set={set} photos={photos} onAdd={addPhotos} onRemove={removePhoto} />}
            </div>

            <div className="mt-8 flex items-center justify-between">
              <button
                type="button" onClick={back} disabled={step === 1}
                className="flex items-center gap-2 rounded-md border border-[#22302f]/25 bg-transparent px-5 py-3 text-sm text-[#22302f]/75 transition-colors hover:border-[#22302f]/50 hover:text-[#22302f] disabled:cursor-not-allowed disabled:opacity-30"
              >
                <ChevronLeft size={14} />
                Back
              </button>
              <button
                type="button" onClick={step < TOTAL ? next : submit} disabled={submitting}
                className="group flex items-center gap-2 rounded-md px-7 py-3.5 text-sm font-semibold transition-[filter] hover:[filter:brightness(1.1)] disabled:cursor-not-allowed disabled:opacity-55"
                style={{ background: TEAL, color: PAPER }}
              >
                {submitting ? "Sending…" : step < TOTAL ? "Continue" : "Send my story"}
                {!submitting && (step < TOTAL ? <ChevronRight size={14} /> : <ArrowRight size={14} className="transition-transform group-hover:translate-x-1" />)}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
});

export default StoryForm;

// ─── Steps ─────────────────────────────────────────────────────────────────────

type SetFn = <K extends keyof FormData>(f: K, v: FormData[K]) => void;
type StepProps = { data: FormData; set: SetFn };

const opts = (o: readonly string[]) => [...o];

function Select({ name, value, onChange, placeholder, options, label }: {
  name: string; value: string; onChange: (v: string) => void; placeholder: string;
  options: { value: string; label: string }[]; label: string;
}) {
  return (
    <select
      name={name} value={value} aria-label={label}
      onChange={e => onChange(e.target.value)}
      className={`${inputCls} cursor-pointer appearance-none`}
      style={{ backgroundImage: "none", color: value ? undefined : "var(--q-muted)" }}
    >
      <option value="" disabled>{placeholder}</option>
      {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

function Long({ name, value, onChange, placeholder, rows = 4, max = 4000 }: {
  name: string; value: string; onChange: (v: string) => void; placeholder?: string; rows?: number; max?: number;
}) {
  return (
    <textarea
      name={name} rows={rows} value={value} maxLength={max}
      onChange={e => onChange(e.target.value)}
      placeholder={placeholder}
      className={`${inputCls} min-h-0 resize-y`}
      onFocus={e => (e.currentTarget.style.borderColor = "var(--accent)")}
      onBlur={e => (e.currentTarget.style.borderColor = "")}
    />
  );
}

function Checkbox({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: React.ReactNode }) {
  return (
    <label className="flex cursor-pointer items-start gap-3.5 text-[0.9rem] leading-relaxed" style={{ color: TEXT }}>
      <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} className="peer sr-only" />
      <span
        aria-hidden
        className="mt-[0.15em] flex h-[20px] w-[20px] shrink-0 items-center justify-center rounded-[4px] border transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2"
        style={{ borderColor: checked ? TEAL : `${TEXT}73`, background: checked ? TEAL : "var(--q-fill)", outlineColor: TEAL }}
      >
        {checked && <Check size={14} strokeWidth={3} color={PAPER} />}
      </span>
      <span>{children}</span>
    </label>
  );
}

function StepAboutYou({ data, set }: StepProps) {
  return (
    <div>
      <QuestionBlock index={1} prompt="Full name" req>
        <Field label="Your full name" name="name" value={data.name} onChange={e => set("name", e.target.value)} />
      </QuestionBlock>
      <QuestionBlock index={2} prompt="Email address" req>
        <Field label="you@example.com" type="email" name="email" value={data.email} onChange={e => set("email", e.target.value)} />
      </QuestionBlock>
      <QuestionBlock index={3} prompt="WhatsApp number (with country code)">
        <Field label="+234 …" type="tel" name="whatsapp" value={data.whatsapp} onChange={e => set("whatsapp", e.target.value)} />
      </QuestionBlock>
      <QuestionBlock index={4} prompt="Instagram handle">
        <label className="relative block">
          <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#22302f]/75"><Instagram size={15} /></span>
          <input
            value={data.instagram} onChange={e => set("instagram", e.target.value)}
            placeholder="@yourhandle" aria-label="Instagram handle"
            autoCapitalize="none" autoCorrect="off" spellCheck={false}
            className={`${inputCls} pl-11`}
            onFocus={e => (e.currentTarget.style.borderColor = "var(--accent)")}
            onBlur={e => (e.currentTarget.style.borderColor = "")}
          />
        </label>
      </QuestionBlock>
      <QuestionBlock index={5} prompt="How should we credit you?" desc="This is how your name appears on your entry. You approve the entry before it goes live." req>
        <SegButtons options={opts(CREDIT_OPTIONS)} value={data.creditAs} onPick={v => set("creditAs", v)} />
      </QuestionBlock>
      <QuestionBlock index={6} prompt="Age range">
        <SegButtons options={opts(AGE_OPTIONS)} value={data.ageRange} onPick={v => set("ageRange", v)} />
      </QuestionBlock>
      <QuestionBlock index={7} prompt="What do you do for work now?" last>
        <Field label="e.g. Product designer, running my own business" name="work" value={data.work} onChange={e => set("work", e.target.value)} />
      </QuestionBlock>
    </div>
  );
}

function StepJourney({ data, set }: StepProps) {
  return (
    <div>
      <QuestionBlock index={8} prompt="Where did you live before moving back? (city, country)" req>
        <Field label="e.g. Toronto, Canada" name="movedFrom" value={data.movedFrom} onChange={e => set("movedFrom", e.target.value)} />
      </QuestionBlock>
      <QuestionBlock index={9} prompt="How many years did you live abroad?" req>
        <Field label="e.g. 12" name="yearsAbroad" value={data.yearsAbroad} onChange={e => set("yearsAbroad", e.target.value)} />
      </QuestionBlock>
      <QuestionBlock index={10} prompt="Where did you move back to? (city, country)" req>
        <Field label="e.g. Lagos, Nigeria" name="movedTo" value={data.movedTo} onChange={e => set("movedTo", e.target.value)} />
      </QuestionBlock>
      <QuestionBlock index={11} prompt="When did you move back?" req>
        <div className="grid grid-cols-2 gap-3">
          <Select
            name="monthReturned" label="Month" placeholder="Month" value={data.monthReturned}
            onChange={v => set("monthReturned", v)}
            options={MONTHS.map((m, i) => ({ value: String(i + 1), label: m }))}
          />
          <Select
            name="yearReturned" label="Year" placeholder="Year" value={data.yearReturned}
            onChange={v => set("yearReturned", v)}
            options={YEARS.map(y => ({ value: y, label: y }))}
          />
        </div>
      </QuestionBlock>
      <QuestionBlock index={12} prompt="Did you move alone, with a partner, or with family?">
        <SegButtons options={opts(MOVED_WITH_OPTIONS)} value={data.movedWith} onPick={v => set("movedWith", v)} />
      </QuestionBlock>
      <QuestionBlock index={13} prompt="Was it planned, or did it happen like Entry 01, on a trip that never ended?" last>
        <SegButtons options={opts(PLANNED_OPTIONS)} value={data.planned} onPick={v => set("planned", v)} />
      </QuestionBlock>
    </div>
  );
}

function StepStory({ data, set }: StepProps) {
  return (
    <div>
      <QuestionBlock index={14} prompt="What made you decide to come home?" req>
        <Long name="whyHome" value={data.whyHome} onChange={v => set("whyHome", v)} placeholder="I knew it was time when…" rows={5} />
      </QuestionBlock>
      <QuestionBlock index={15} prompt="What did the planning actually involve?" desc="Job, housing, schools, paperwork, shipping.">
        <Long name="planning" value={data.planning} onChange={v => set("planning", v)} />
      </QuestionBlock>
      <QuestionBlock index={16} prompt="What surprised you most in your first three months?" req>
        <Long name="surprised" value={data.surprised} onChange={v => set("surprised", v)} />
      </QuestionBlock>
      <QuestionBlock
        index={17}
        prompt="What did it really cost?"
        desc="Share whatever you are comfortable with: moving costs, rent, monthly living costs, or how your income changed."
      >
        <Long name="cost" value={data.cost} onChange={v => set("cost", v)} />
      </QuestionBlock>
      <QuestionBlock index={18} prompt="What was the hardest cultural adjustment?">
        <Long name="hardestAdjustment" value={data.hardestAdjustment} onChange={v => set("hardestAdjustment", v)} />
      </QuestionBlock>
      <QuestionBlock index={19} prompt="What does an ordinary day look like for you now?">
        <Long name="ordinaryDay" value={data.ordinaryDay} onChange={v => set("ordinaryDay", v)} />
      </QuestionBlock>
      <QuestionBlock index={20} prompt="What do you miss about where you lived before?">
        <Long name="miss" value={data.miss} onChange={v => set("miss", v)} rows={3} />
      </QuestionBlock>
      <QuestionBlock index={21} prompt="What made you stay?" req>
        <Long name="whyStayed" value={data.whyStayed} onChange={v => set("whyStayed", v)} />
      </QuestionBlock>
      <QuestionBlock index={22} prompt="One thing you wish someone had told you before you moved" req>
        <Field label="Nobody told me…" name="wishToldBefore" value={data.wishToldBefore} onChange={e => set("wishToldBefore", e.target.value.slice(0, 300))} />
      </QuestionBlock>
      <QuestionBlock index={23} prompt="Your advice for someone still deciding, in one or two sentences" last>
        <Area label="Your advice" name="advice" value={data.advice} onChange={e => set("advice", e.target.value.slice(0, 1000))} rows={3} />
      </QuestionBlock>
    </div>
  );
}

function StepNext({ data, set, photos, onAdd, onRemove }: StepProps & {
  photos: Photo[]; onAdd: (f: FileList | File[] | null) => void; onRemove: (i: number) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const full = photos.length >= MAX_PHOTOS;

  return (
    <div>
      <QuestionBlock index={24} prompt="Upload 1–3 photos from your journey (optional)">
        {photos.length > 0 && (
          <div className="mb-4 flex flex-wrap gap-3">
            {photos.map((p, i) => (
              <div key={p.url} className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element -- local object URL preview */}
                <img src={p.url} alt={`Photo ${i + 1}`} className="h-28 w-24 rounded-sm object-cover ring-1 ring-[#22302f]/20" />
                <button
                  type="button" onClick={() => onRemove(i)} aria-label={`Remove photo ${i + 1}`}
                  className="absolute -right-2 -top-2 flex h-7 w-7 items-center justify-center rounded-full shadow"
                  style={{ background: TEXT, color: PAPER }}
                >
                  <X size={13} />
                </button>
              </div>
            ))}
          </div>
        )}
        {!full && (
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            onDragOver={e => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={e => { e.preventDefault(); setDragging(false); onAdd(e.dataTransfer.files); }}
            className="flex w-full flex-col items-center justify-center gap-2 rounded-md border border-dashed px-4 py-8 text-center transition-colors"
            style={{ borderColor: dragging ? TEAL : `${TEXT}4d`, background: dragging ? `${TEAL}10` : "var(--q-fill)" }}
          >
            <ImagePlus size={22} style={{ color: TEAL }} />
            <span className="text-sm text-[#22302f]/85">
              {photos.length ? `Add another (${MAX_PHOTOS - photos.length} left)` : "Tap to choose photos, or drop them here"}
            </span>
            <span className="text-xs text-[#22302f]/75">JPG, PNG, WebP or HEIC</span>
          </button>
        )}
        <input
          ref={fileRef} type="file" accept="image/*" multiple className="hidden"
          onChange={e => { onAdd(e.target.files); e.target.value = ""; }}
        />
      </QuestionBlock>

      <QuestionBlock index={25} prompt="Would you be open to a short voice note or video conversation with the RÌNWÁ team?" req>
        <SegButtons options={opts(CONVERSATION_OPTIONS)} value={data.conversation} onPick={v => set("conversation", v)} />
      </QuestionBlock>

      <QuestionBlock index={26} prompt="Would you like to hear about RÌNWÁ homecoming experiences, cohorts and events?">
        <Checkbox checked={data.wantsUpdates} onChange={v => set("wantsUpdates", v)}>
          Yes, keep me posted.
        </Checkbox>
      </QuestionBlock>

      <QuestionBlock index={27} prompt="How did you hear about ILÉ WA?">
        <SegButtons options={opts(HEARD_FROM_OPTIONS)} value={data.heardFrom} onPick={v => set("heardFrom", v)} />
      </QuestionBlock>

      <div className="rounded-md border p-5" style={{ borderColor: `${TEXT}33`, background: "var(--q-fill)" }}>
        <p className="mb-4 text-[0.68rem] font-semibold uppercase tracking-[0.26em]" style={{ color: RUST }}>
          Consent <span style={{ color: TEAL }}>*</span>
        </p>
        <div className="grid gap-4">
          {CONSENTS.map(c => (
            <Checkbox key={c.field} checked={data[c.field]} onChange={v => set(c.field, v)}>{c.text}</Checkbox>
          ))}
        </div>
        <p className="mt-5 text-[0.8rem] leading-relaxed text-[#22302f]/75">
          Read how we handle your story and photos in our{" "}
          <Link href="/privacy#stories" target="_blank" className="underline underline-offset-4 hover:text-[#22302f]">privacy policy</Link>.
        </p>
      </div>
    </div>
  );
}

// ─── Stamped entry ─────────────────────────────────────────────────────────────
// The thank-you moment: their answers appear as an entry on a cream passport
// page, then the Came Home seal drops from above, slams down with a shake and
// a ring of ink, and settles slightly crooked — like a real border stamp.

const DROP_DELAY = 0.9;
const DROP_DURATION = 0.42;

function StampedEntry({ entry }: { entry: Stamped }) {
  const reduced = useReducedMotion();
  const impact = DROP_DELAY + DROP_DURATION;

  useEffect(() => {
    if (reduced) return;
    const t = window.setTimeout(() => navigator.vibrate?.(35), impact * 1000);
    return () => window.clearTimeout(t);
  }, [reduced, impact]);

  const today = new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }).toUpperCase();
  const founding = entry.contributorNo === null || entry.contributorNo <= FOUNDING_SPOTS;

  return (
    <div className="flex flex-col items-center text-center">
      <motion.div
        className="relative w-full max-w-xl"
        initial={{ opacity: 0, y: reduced ? 0 : 30, rotate: reduced ? 0 : -1 }}
        animate={reduced
          ? { opacity: 1 }
          : { opacity: 1, y: [30, 0, 0, 5, -2, 0], rotate: [-1, -1, -1, -1.6, -0.8, -1] }}
        transition={reduced
          ? { duration: 0.3 }
          : { duration: impact + 0.25, times: [0, 0.4, impact / (impact + 0.25) - 0.01, impact / (impact + 0.25) + 0.04, 0.95, 1], ease: "easeOut" }}
      >
        {/* Passport page */}
        <div
          className="relative overflow-hidden rounded-md p-6 text-left shadow-[0_40px_90px_-30px_rgba(0,0,0,0.85)] sm:p-9"
          style={{
            background: PAPER,
            color: TEXT,
            backgroundImage: `repeating-radial-gradient(circle at 85% 110%, transparent 0 14px, ${INK}0d 14px 15px), repeating-linear-gradient(0deg, transparent 0 31px, ${INK}0a 31px 32px)`,
          }}
        >
          <div className="flex items-start justify-between gap-4 border-b pb-4" style={{ borderColor: `${INK}33` }}>
            <div>
              <p className="text-[0.58rem] font-semibold uppercase tracking-[0.36em]" style={{ color: INK }}>ILÉ WA by RÌNWÁ · {founding ? "Founding contributor" : "Contributor"}</p>
              <p className="mt-1 font-serif text-2xl" style={{ fontFamily: "var(--font-serif)" }}>Our Home · Came Home</p>
            </div>
            {entry.contributorNo !== null && (
              <p className="shrink-0 text-right font-mono text-[0.66rem] uppercase tracking-[0.18em]" style={{ color: `${INK}cc` }}>
                Story<br />№ {String(entry.contributorNo).padStart(3, "0")}
              </p>
            )}
          </div>

          <div className="mt-6 flex gap-5 sm:gap-7">
            {entry.photo ? (
              // The frame takes the photo's own shape so nothing is cropped.
              <div className="shrink-0 self-start rounded-[2px] p-1 ring-1" style={{ background: "#e6ddcf", ["--tw-ring-color" as any]: `${INK}40` }}>
                {/* eslint-disable-next-line @next/next/no-img-element -- local object URL */}
                <img
                  src={entry.photo} alt=""
                  className="block h-auto max-h-40 w-auto max-w-[6.5rem] object-contain grayscale-[35%] sepia-[20%] sm:max-h-48 sm:max-w-[9rem]"
                />
              </div>
            ) : (
              <div className="h-32 w-24 shrink-0 overflow-hidden rounded-[2px] ring-1 sm:h-36 sm:w-28" style={{ background: "#e6ddcf", ["--tw-ring-color" as any]: `${INK}40` }}>
                <RinwaStamp size={96} color={`${INK}`} label="Came Home" className="m-auto mt-5 opacity-25 sm:mt-7" />
              </div>
            )}
            <dl className="grid min-w-0 flex-1 gap-3.5 text-sm">
              <EntryLine label="Name" value={entry.displayName} />
              <EntryLine label="Lived in" value={entry.movedFrom} />
              <EntryLine label="Came home to" value={entry.movedTo} />
              <EntryLine label="Moved back" value={entry.when} />
              <EntryLine label="Story received" value={today} />
            </dl>
          </div>

          {/* Impact ink ring */}
          {!reduced && (
            <motion.div
              className="pointer-events-none absolute bottom-[2%] right-[4%] h-44 w-44 rounded-full sm:h-52 sm:w-52"
              style={{ border: `3px solid ${INK}` }}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: [0, 0.35, 0], scale: [0.9, 1, 1.45] }}
              transition={{ delay: impact - 0.02, duration: 0.65, ease: "easeOut" }}
            />
          )}

          {/* Stamp shadow, closing in as the stamp comes down */}
          {!reduced && (
            <motion.div
              className="pointer-events-none absolute bottom-[2%] right-[4%] h-44 w-44 rounded-full sm:h-52 sm:w-52"
              style={{ background: "radial-gradient(circle, rgba(0,0,0,0.35), transparent 70%)" }}
              initial={{ opacity: 0, scale: 1.7 }}
              animate={{ opacity: [0, 0.6, 0], scale: [1.7, 1, 1] }}
              transition={{ delay: DROP_DELAY - 0.15, duration: DROP_DURATION + 0.25, times: [0, 0.75, 1] }}
            />
          )}

          {/* The stamp */}
          <motion.div
            className="pointer-events-none absolute bottom-[2%] right-[4%] h-44 w-44 sm:h-52 sm:w-52"
            style={{ mixBlendMode: "multiply" }}
            initial={reduced ? { opacity: 0, rotate: -12 } : { opacity: 0, scale: 2.8, rotate: -34, y: -60 }}
            animate={reduced
              ? { opacity: 0.88, rotate: -12 }
              : { opacity: [0, 1, 0.9], scale: [2.8, 0.94, 1], rotate: [-34, -11, -12], y: [-60, 0, 0] }}
            transition={reduced
              ? { delay: 0.3, duration: 0.4 }
              : { delay: DROP_DELAY, duration: DROP_DURATION + 0.18, times: [0, 0.7, 1], ease: [0.55, 0, 0.9, 0.35] }}
          >
            <RinwaStamp size={208} color={INK} worn label="Came Home" className="h-full w-full" />
          </motion.div>
        </div>
      </motion.div>

      {/* Confirmation message */}
      <motion.div
        initial={{ opacity: 0, y: reduced ? 0 : 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: reduced ? 0.5 : impact + 0.45, duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
        className="mt-12 flex flex-col items-center"
      >
        <p className="mb-4 text-[0.6rem] uppercase tracking-[0.45em]" style={{ color: GOLD }}>Stamped &amp; received</p>
        <h3 className="max-w-xl font-serif text-[clamp(2rem,5.5vw,3.2rem)] leading-[1.05] tracking-tight text-white" style={{ fontFamily: "var(--font-serif)" }}>
          Thank you. Your story is in.
        </h3>
        <div className="mt-5 max-w-md space-y-4 text-[0.95rem] leading-relaxed text-white/60">
          <p>
            {founding ? "You are now one of ILÉ WA\u2019s founding contributors." : "Your story is now part of ILÉ WA."} We will reach out within {ILEWA.replyWithin} to
            talk about next steps, and you will see your entry before it is published.
          </p>
          <p>
            In the meantime, follow the archive on Instagram{" "}
            <a href={ILEWA.instagramUrl} target="_blank" rel="noopener noreferrer" className="text-white/85 underline underline-offset-4">{ILEWA.instagramHandle}</a>{" "}
            and share {ILEWA.hashtag} with someone who is still deciding.
          </p>
          <p className="font-serif text-lg text-white/80" style={{ fontFamily: "var(--font-serif)" }}>— Badé and the RÌNWÁ team</p>
        </div>
        <a
          href={ILEWA.instagramUrl} target="_blank" rel="noopener noreferrer"
          className="group mt-10 inline-flex items-center gap-3 rounded-md border px-8 py-4 text-xs font-semibold uppercase tracking-[0.28em] transition-colors"
          style={{ borderColor: `${GOLD}59`, background: `${GOLD}1a`, color: GOLD }}
        >
          Follow the archive
          <ArrowRight size={15} className="transition-transform group-hover:translate-x-1" />
        </a>
      </motion.div>
    </div>
  );
}

function EntryLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="border-b border-dashed pb-1.5" style={{ borderColor: `${INK}40` }}>
      <dt className="text-[0.56rem] font-semibold uppercase tracking-[0.3em]" style={{ color: `${INK}b3` }}>{label}</dt>
      <dd className="truncate font-serif text-lg leading-tight" style={{ fontFamily: "var(--font-serif)" }}>{value}</dd>
    </div>
  );
}
