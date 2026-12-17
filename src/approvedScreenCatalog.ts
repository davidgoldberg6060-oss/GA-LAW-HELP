/** Navy and gold screen catalog. Official indexes only; no invented code text. */
export const NAVY = "#02111d";
export const GOLD = "#e2b54e";

export type ScreenId =
  | "home"
  | "cases"
  | "ai"
  | "tools"
  | "laws"
  | "court"
  | "forms"
  | "analysis"
  | "defenders"
  | "pd"
  | "prep"
  | "paper"
  | "rights"
  | "resources"
  | "emergency"
  | "dark"
  | "settings"
  | "feedback"
  | "logout"
  // Dec 16 redesign preview (Option B): task-first home and one menu.
  | "mycase"
  | "loved"
  | "funny"
  | "police"
  | "delete";

export type ScreenItem = { id: ScreenId; label: string; hint: string; requiresSignIn: boolean };

/** Option B home: five situations, written for the person reading (often a family member or friend helping someone). */
export type Situation = { id: "custody" | "court" | "civil" | "loved" | "question"; label: string; hint: string };
export const SITUATIONS: Situation[] = [
  { id: "custody", label: "Someone was arrested or is in jail", hint: "Bond, first court date, and what family can do now" },
  { id: "court", label: "A court date is coming up", hint: "What to bring, what to expect, and how to prepare" },
  { id: "civil", label: "Eviction, debt or another money problem", hint: "Deadlines to answer and low-cost ways to respond" },
  { id: "loved", label: "Helping a loved one in custody", hint: "Find them, visits, calls, mail and money – official links" },
  { id: "question", label: "I just have a question", hint: "Ask in your own words and get Georgia legal information" },
];

/** Kept for older imports: the tools the menu lists (the home no longer repeats them as tiles). */
export const homeTiles: ScreenItem[] = [
  { id: "mycase", label: "My Case (step by step)", hint: "Next steps, deadlines and the laws for a case stage", requiresSignIn: false },
  { id: "ai", label: "Ask a question", hint: "AI Help with Georgia legal information", requiresSignIn: false },
  { id: "loved", label: "Help a loved one in custody", hint: "Locator, visits, calls, mail and money", requiresSignIn: false },
  { id: "prep", label: "Courtroom prep", hint: "Day before and day of court", requiresSignIn: false },
  { id: "paper", label: "Paper reader", hint: "Photograph a court paper or order", requiresSignIn: false },
  { id: "defenders", label: "Public Defenders", hint: "Offices and how to check a lawyer", requiresSignIn: false },
  { id: "pd", label: "Problem with a public defender?", hint: "When to act, letters, and motions", requiresSignIn: false },
  { id: "laws", label: "Georgia Laws", hint: "Statutes and cases", requiresSignIn: false },
  { id: "court", label: "Court Info", hint: "Courts and procedure", requiresSignIn: false },
  { id: "forms", label: "Legal Forms", hint: "Criminal, civil, family", requiresSignIn: false },
  { id: "rights", label: "Know Your Rights", hint: "Police encounters in plain language", requiresSignIn: false },
  { id: "police", label: "Talk to police safely", hint: "Encounter safety mode and recordings", requiresSignIn: false },
  { id: "resources", label: "Resources", hint: "Legal aid and Citizen Help", requiresSignIn: false },
  { id: "cases", label: "My saved cases", hint: "Private case workspace and documents", requiresSignIn: true },
];

/** The one menu. Funny & Weird Laws lives here now, not on the home screen. */
export const drawerItems: ScreenItem[] = [
  { id: "home", label: "Home", hint: "What's happening?", requiresSignIn: false },
  ...homeTiles,
  { id: "emergency", label: "Emergency Help", hint: "Call 911 for danger", requiresSignIn: false },
  { id: "funny", label: "Funny & Weird Laws", hint: "Real Georgia laws that sound made up", requiresSignIn: false },
  { id: "settings", label: "Settings", hint: "Language, voice and display", requiresSignIn: false },
  { id: "feedback", label: "Send feedback", hint: "Help us improve the app", requiresSignIn: false },
  { id: "delete", label: "Delete my data", hint: "Remove what the app saved", requiresSignIn: false },
  { id: "logout", label: "Log Out", hint: "End this session", requiresSignIn: false },
];

export type LawTitle = { number: number; name: string; codeIndexUrl: string; caseLawIndexUrl: string };

export const CODE_REVISION_URL = "https://www.legis.ga.gov/joint-offices/code-revision";
export const UNANNOTATED_RELEASE_URL = "https://archive.org/details/gov.ga.ocga.2018";
export const SUPREME_OPINIONS_URL = "https://www.gasupreme.us/";
export const APPEALS_OPINIONS_URL = "https://www.gaappeals.us/";

export const lawTitles: LawTitle[] = [
  { number: 16, name: "Crimes and Offenses", codeIndexUrl: CODE_REVISION_URL, caseLawIndexUrl: SUPREME_OPINIONS_URL },
  { number: 17, name: "Criminal Procedure", codeIndexUrl: CODE_REVISION_URL, caseLawIndexUrl: SUPREME_OPINIONS_URL },
  { number: 19, name: "Domestic Relations", codeIndexUrl: CODE_REVISION_URL, caseLawIndexUrl: APPEALS_OPINIONS_URL },
  { number: 40, name: "Motor Vehicles and Traffic", codeIndexUrl: CODE_REVISION_URL, caseLawIndexUrl: APPEALS_OPINIONS_URL },
  { number: 42, name: "Penal Institutions", codeIndexUrl: CODE_REVISION_URL, caseLawIndexUrl: SUPREME_OPINIONS_URL },
  { number: 44, name: "Property", codeIndexUrl: CODE_REVISION_URL, caseLawIndexUrl: APPEALS_OPINIONS_URL },
];

export const formGroups = [
  { id: "criminal", label: "Criminal", url: "https://georgiacourts.gov/tag/forms/", note: "Official Georgia Courts forms index, including inmate civil and habeas starting points. Not a completed pleading." },
  { id: "civil", label: "Civil", url: "https://georgiacourts.gov/tag/forms/", note: "Official forms index only. Local clerk rules still control filing." },
  { id: "family", label: "Family", url: "https://georgiacourts.gov/tag/forms/", note: "Official family and divorce form index. Not advice about custody or support." },
];

export const rightsTopics = [
  { id: "arrest", label: "Arrest", scenario: "arrest" },
  { id: "encounter", label: "Police encounter", scenario: "public" },
  { id: "court", label: "Court", scenario: "questioning" },
  { id: "jail", label: "Jail", scenario: "arrest" },
  { id: "constitutional", label: "Constitutional rights", scenario: "questioning" },
] as const;

export const resourceLinks = [
  { title: "Georgia Legal Services Program", url: "https://www.glsp.org/" },
  { title: "State Bar of Georgia — Find Legal Help", url: "https://www.gabar.org/" },
  { title: "Georgia Courts", url: "https://georgiacourts.gov/" },
];

export const courtLinks = [
  { title: "Supreme Court of Georgia", url: "https://www.gasupreme.us/" },
  { title: "Court of Appeals of Georgia", url: "https://www.gaappeals.us/" },
  { title: "Georgia Courts directory", url: "https://georgiacourts.gov/" },
];

export const SAFETY_NOTICE =
  "Do not resist, run, lie, or destroy evidence. Ask whether you are free to leave, state that you choose to remain silent, and ask for a lawyer. This is not a substitute for a licensed Georgia attorney.";
