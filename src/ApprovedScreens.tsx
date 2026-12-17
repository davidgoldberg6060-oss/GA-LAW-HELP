import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { HelpLovedOne } from "./HelpLovedOne";
import { STILL_WORKING_MS, isRetryable } from "./slowAnswer";
import { SECTION_VISIBLE, isCivilPlanAnswer, isPlanAnswer, structureAnswer, teaser, type AnswerSection, type LawRef } from "./answerSections";
import { continuityLine, lineId, loadThread, saveThread, type ChatLine } from "./chatThread";
import type { AiHelpReply, Continuity } from "./guestPublic";
import { aiHelpQuestionOnOpen } from "./aiHelpNav";
import { CITIZEN_DISCLAIMER, CITIZEN_FEATURES } from "./citizenHelp";
import {
  APPEALS_OPINIONS_URL,
  CODE_REVISION_URL,
  SAFETY_NOTICE,
  UNANNOTATED_RELEASE_URL,
  courtLinks,
  drawerItems,
  formGroups,
  lawTitles,
  resourceLinks,
  rightsTopics,
  type ScreenId,
} from "./approvedScreenCatalog";
import FeedbackForm from "./FeedbackForm";
import { markPromptSeen, promptDue, setScreen, trackFeature } from "./usage";
import CourtroomPrepScreen from "./CourtroomPrepScreen";
import PaperReaderScreen from "./PaperReaderScreen";
import PublicDefendersScreen from "./PublicDefendersScreen";
import PublicDefenderProblemsScreen from "./PublicDefenderProblemsScreen";
import { detectsPdProblem } from "./publicDefenderProblems";
import { getLang, getVoice, setLang, setVoice, t, type Lang, type VoiceId } from "./i18n";
import { downloadPdf } from "./planPdf";
import { isSupported, speak, stop } from "./readAloud";
import type { PaperResult, ReadPaper, TranslatePaper } from "./paperApi";

type Scenario = "traffic" | "public" | "home" | "questioning" | "arrest" | "witness";

type Props = {
  signedIn: boolean;
  onSignIn: () => void;
  onCases: () => void;
  onAnalysis: () => void;
  onLogout: () => void;
  onRights: (scenario: Scenario) => void;
  onAsk: (question: string) => void;
  /** Current text of the page's main question field (read-only; AI Help never writes to it). */
  heroDraft?: string;
  askGuest?: (question: string) => Promise<AiHelpReply>;
  /** Opens My Case at a stage with the situation pre-filled (its motion maker drafts the motions). */
  onOpenCase?: (stage: string, situation: string) => void;
  /** Server side of per-screen continuity (device token); every call may resolve to null for plain guests. */
  chatScreen?: {
    load: (feature: string) => Promise<Continuity | null>;
    startFresh: (feature: string) => Promise<void>;
    forgetTurn: (turn: number) => Promise<void>;
  };
  readPaper?: ReadPaper;
  translatePaper?: TranslatePaper;
  /** Opens My Case (step-by-step guide) on the page. */
  onMyCase?: () => void;
  /** Opens the police-encounter safety tool (recordings live there too). */
  onPolice?: () => void;
  /** Funny & Weird Laws, shown from the menu (no longer on the home screen). */
  funny?: ReactNode;
};

const AI_FEATURE = "ai_help";
const BUILD_PREFIX = /^Build (?:my defense plan|a case plan) for this:\s*/i;
const AI_LABEL = "AI Help";
const browserStore = () => (typeof window !== "undefined" ? window.localStorage : undefined);
const FEATURE_BY_SCREEN: Partial<Record<ScreenId, "chat" | "case_check" | "motion_maker" | "funny_laws" | "find_legal_help" | "uploads">> = {
  ai: "chat",
  cases: "case_check",
  analysis: "case_check",
  tools: "motion_maker",
  forms: "motion_maker",
  resources: "find_legal_help",
  defenders: "find_legal_help",
  pd: "find_legal_help",
};

function SectionBlock({ section, onAsk }: { section: AnswerSection; onAsk?: (q: string) => void }) {
  const [open, setOpen] = useState(false);
  const [all, setAll] = useState(false);
  const shown = all ? section.items : section.items.slice(0, SECTION_VISIBLE);
  const hidden = section.items.length - shown.length;
  const peek = teaser(section);
  const count = section.items.length;
  const bodyId = "ans-" + useId();
  return (
    <div className={"ansSec ansSec-" + section.kind + (open ? " isOpen" : "")}>
      <button type="button" className="ansSum" aria-expanded={open} aria-controls={bodyId} onClick={() => setOpen((v) => !v)}>
        <span className="ansSecTitle">
          {section.title}
          {count > 0 && <span className="ansCount" aria-label={count + " items"}> ({count})</span>}
        </span>
        <span className="ansChevron" aria-hidden="true" />
        {peek && <span className="ansPeek" aria-hidden={open}>{peek}</span>}
      </button>
      {/* Height + fade (~200ms) via a 0fr→1fr grid row; instant when reduced motion is on. */}
      <div id={bodyId} className="ansBody" role="region" aria-label={section.title} inert={!open}>
        <div className="ansBodyInner">
          {count > 0 && (
            <ul className="ansItems">
              {shown.map((item, i) => (
                <li key={i}>
                  {section.kind === "ask" && onAsk ? (
                    <button type="button" className="ansHead ansAsk" aria-label={"Ask: " + item.head} onClick={() => onAsk(item.head)}>{item.head}</button>
                  ) : (
                    <span className="ansHead">{item.head}</span>
                  )}
                  {item.detail && <span className="ansDetail">{item.detail}</span>}
                  {item.meta && <span className="ansMeta">{item.meta}</span>}
                </li>
              ))}
            </ul>
          )}
          {hidden > 0 && (
            <button type="button" className="ansMore" onClick={() => setAll(true)}>Show {hidden} more</button>
          )}
          {section.notes.map((n, i) => <p key={i} className="ansSideNote">{n}</p>)}
        </div>
      </div>
    </div>
  );
}

/** One answer: a short "Quick answer" first; the full breakdown stays behind "Show details" until the reader asks for it. */
export function AnswerBody({ text, laws, onAsk }: { text: string; laws?: LawRef[]; onAsk?: (q: string) => void }) {
  const a = structureAnswer(text, laws);
  const [details, setDetails] = useState(false);
  const detailsId = "ans-details-" + useId();
  if (!a.sections.length) return <div className="chatAnswer"><p className="ansQuickText">{a.quick || text}</p></div>;
  return (
    <div className="chatAnswer">
      {a.plan && <p className="ansPlan" role="heading" aria-level={3}>{a.plan}</p>}
      {a.quick && (
        <div className="ansQuick">
          <span className="ansQuickLabel">Quick answer</span>
          <p className="ansQuickText">{a.quick}</p>
        </div>
      )}
      <button type="button" className="ansDetailsToggle" aria-expanded={details} aria-controls={detailsId} onClick={() => setDetails((v) => !v)}>
        {details ? "Hide details" : "Show details (" + a.sections.length + (a.sections.length === 1 ? " section)" : " sections)")}
      </button>
      {details && (
        <div className="ansSections" id={detailsId}>
          {a.sections.map((s) => <SectionBlock key={s.id} section={s} onAsk={onAsk} />)}
        </div>
      )}
      {a.note && <p className="ansFootnote">{a.note}</p>}
    </div>
  );
}

export default function ApprovedScreens(props: Props) {
  const [drawer, setDrawer] = useState(false);
  const [panel, setPanel] = useState<ScreenId>("home");
  const [titleNumber, setTitleNumber] = useState(16);
  const [codeTab, setCodeTab] = useState(true);
  const [dark, setDark] = useState(true);
  const [question, setQuestion] = useState("");
  const aiQuestionRef = useRef<HTMLTextAreaElement>(null);
  // AI Help keeps its own thread on this device and resumes it; other screens keep theirs.
  const [chat, setChat] = useState<ChatLine[]>(() => loadThread(browserStore(), AI_FEATURE));
  const [chatBusy, setChatBusy] = useState(false);
  const [chatNotice, setChatNotice] = useState("");
  const [retryText, setRetryText] = useState("");
  const [stillWorking, setStillWorking] = useState(false);
  useEffect(() => {
    if (!chatBusy) { setStillWorking(false); return; }
    const timer = window.setTimeout(() => setStillWorking(true), STILL_WORKING_MS);
    return () => window.clearTimeout(timer);
  }, [chatBusy]);
  const [carryLine, setCarryLine] = useState("");
  const [askFeedback, setAskFeedback] = useState(false);
  const [lang, setLangState] = useState<Lang>(() => getLang());
  const [voice, setVoiceState] = useState<VoiceId>(() => getVoice());
  const [speaking, setSpeaking] = useState(false);
  const [prepType, setPrepType] = useState("");
  const chatEndRef = useRef<HTMLDivElement>(null);
  const title = lawTitles.find((row) => row.number === titleNumber) || lawTitles[0];

  /** The user's own situation for "Build a case plan": their latest message that isn't the button itself. */
  function lastSituation(rows: ChatLine[]): string {
    const own = rows.filter((r) => r.role === "user").map((r) => r.text.replace(BUILD_PREFIX, "").trim()).filter((t) => t && !/^build (?:my defen[cs]e|a case plan)/i.test(t));
    return own[own.length - 1] || "";
  }

  function buildDefense() {
    const situation = lastSituation(chat);
    void askChat(situation ? "Build a case plan for this: " + situation : "Build a case plan");
  }

  function sendGuestChat() {
    return askChat();
  }

  async function askChat(asText?: string) {
    const textValue = (asText ?? question).trim();
    if (!textValue || chatBusy) return;
    const asked: ChatLine = { id: lineId(), role: "user", text: textValue };
    setChat((rows) => [...rows, asked]);
    if (asText === undefined) setQuestion("");
    setChatBusy(true);
    setChatNotice("");
    setRetryText("");
    try {
      if (!props.askGuest) {
        props.onAsk(textValue);
        setChat((rows) => [...rows, { id: lineId(), role: "assistant", text: "Sent to guest research on /public/rights-assistant. This chat does not open a private case." }]);
        return;
      }
      const reply = await props.askGuest(textValue);
      const turn = reply.turnId;
      setChat((rows) => [
        ...rows.map((row) => (row.id === asked.id ? { ...row, turn } : row)),
        { id: lineId(), role: "assistant", text: reply.answer || "No grounded answer was returned.", turn, laws: reply.laws, followUps: reply.followUps, followUpWhy: reply.followUpWhy,
          caseStage: reply.caseStage, situation: textValue.replace(BUILD_PREFIX, "").slice(0, 2000), publicDefenderProblems: reply.publicDefenderProblems },
      ]);
      const carried = continuityLine(reply.continuity, AI_LABEL);
      if (carried) setCarryLine(carried);
      setChatNotice(reply.notice || "");
    } catch (error) {
      setChatNotice(error instanceof Error ? error.message : "Guest research is unavailable.");
      if (isRetryable(error)) {
        // Keep the question, but take it out of the thread so Retry doesn't show it twice.
        setChat((rows) => rows.filter((row) => row.id !== asked.id));
        setRetryText(textValue);
      }
    } finally {
      setChatBusy(false);
      aiQuestionRef.current?.focus();
    }
  }

  function deleteLine(line: ChatLine) {
    if (!window.confirm("Delete this message? It will be removed from this chat. This can't be undone.")) return;
    // Deleting either half of a question-and-answer also stops the AI from building on it.
    setChat((rows) => rows.filter((row) => row.id !== line.id && !(line.turn && row.turn === line.turn)));
    if (line.turn) props.chatScreen?.forgetTurn(line.turn).catch(() => undefined);
  }

  function startFresh() {
    if (!window.confirm("Start fresh? This screen's messages will be deleted and the AI won't build on them. This can't be undone.")) return;
    setChat([]);
    setCarryLine("");
    setChatNotice("");
    props.chatScreen?.startFresh(AI_FEATURE).catch(() => undefined);
  }

  useEffect(() => saveThread(browserStore(), AI_FEATURE, chat), [chat]);

  // Signing out clears saved chats; show the (now empty) saved thread.
  useEffect(() => {
    if (!props.signedIn) setChat(loadThread(browserStore(), AI_FEATURE));
  }, [props.signedIn]);

  // Opening AI Help shows at most one quiet line about the last topic elsewhere in the app.
  useEffect(() => {
    if (panel !== "ai" || !props.chatScreen) return;
    let live = true;
    props.chatScreen.load(AI_FEATURE).then((c) => { if (live) setCarryLine(continuityLine(c, AI_LABEL)); }).catch(() => undefined);
    return () => { live = false; };
  }, [panel, props.chatScreen]);

  // Keep the newest message (or the typing indicator) in view, without jumping.
  useLayoutEffect(() => {
    if (panel !== "ai") return;
    const end = chatEndRef.current;
    if (!end || typeof end.scrollIntoView !== "function") return;
    const reduce = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    end.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "end" });
  }, [chat.length, chatBusy, panel]);

  function open(id: ScreenId) {
    if ((id === "cases" || id === "analysis") && !props.signedIn) {
      props.onSignIn();
      return;
    }
    if (id === "cases") {
      props.onCases();
      return;
    }
    if (id === "analysis") {
      props.onAnalysis();
      return;
    }
    if (id === "mycase") {
      setPanel("home");
      setDrawer(false);
      props.onMyCase?.();
      return;
    }
    if (id === "police") {
      setDrawer(false);
      props.onPolice?.();
      return;
    }
    if (id === "delete") {
      setDrawer(false);
      window.location.assign("/delete-account");
      return;
    }
    if (id === "logout") {
      props.onLogout();
      setDrawer(false);
      return;
    }
    if (id === "dark") {
      const next = !dark;
      setDark(next);
      document.documentElement.dataset.theme = next ? "navy" : "light";
      setPanel("dark");
      setDrawer(false);
      return;
    }
    if (id === "ai") {
      // Opening AI Help must not invent or submit a question, or touch the main search field.
      setQuestion((current) => aiHelpQuestionOnOpen(current, props.heroDraft));
    }
    if (id === "rights") props.onRights("public");
    setPanel(id);
    setDrawer(false);
    setScreen(id);
    const feature = FEATURE_BY_SCREEN[id];
    if (feature) trackFeature(feature);
  }

  useEffect(() => {
    if (panel === "ai") aiQuestionRef.current?.focus();
  }, [panel]);

  useEffect(() => { setAskFeedback(promptDue()); }, []);

  useEffect(() => {
    function onOpen() { setPanel("feedback"); setDrawer(false); setScreen("feedback"); }
    function onHash() { if (location.hash === "#feedback") onOpen(); }
    function onOpenScreen(e: Event) {
      const detail = (e as CustomEvent<{ id: ScreenId; draft?: string }>).detail;
      if (!detail?.id) return;
      if (detail.id === "ai" && detail.draft) setQuestion(detail.draft);
      open(detail.id);
      if (detail.id === "ai" && detail.draft) setQuestion(detail.draft);
      requestAnimationFrame(() => document.querySelector(".approvedPanel")?.scrollIntoView({ behavior: "smooth", block: "start" }));
    }
    window.addEventListener("ga-open-screen", onOpenScreen);
    window.addEventListener("ga-open-feedback", onOpen);
    window.addEventListener("hashchange", onHash);
    onHash();
    return () => {
      window.removeEventListener("ga-open-screen", onOpenScreen);
      window.removeEventListener("ga-open-feedback", onOpen);
      window.removeEventListener("hashchange", onHash);
    };
  }, []);

  return (
    <section className="approvedShell" aria-label="STANDALONE ASSISTANT screens">
      <div className="approvedBar">
        <button type="button" onClick={() => setDrawer(true)} aria-label="Open menu" aria-expanded={drawer}>☰ Menu</button>
        {panel !== "home" && <button type="button" onClick={() => open("home")}>← Home</button>}
      </div>
      {drawer && (
        <div className="approvedDrawer" role="dialog" aria-label="Menu">
          <button type="button" className="approvedClose" onClick={() => setDrawer(false)}>Close menu</button>
          {drawerItems.filter((item) => item.id !== "logout" || props.signedIn).map((item) => (
            <button type="button" key={item.id} onClick={() => open(item.id)}>
              {item.label}
              <small>{item.requiresSignIn && !props.signedIn ? item.hint + " (sign in)" : item.hint}</small>
            </button>
          ))}
        </div>
      )}
      {askFeedback && panel === "home" && (
        <div className="feedbackPrompt" role="dialog" aria-label="How is the app so far?">
          <span><strong>How's the app so far?</strong><small>A 10-second rating helps us improve. You can skip this.</small></span>
          <span className="promptActions">
            <button type="button" onClick={() => { markPromptSeen(); setAskFeedback(false); open("feedback"); }}>Rate the app</button>
            <button type="button" onClick={() => { markPromptSeen(); setAskFeedback(false); }}>Not now</button>
          </span>
        </div>
      )}
      {panel !== "home" && (
        <div className="approvedPanel">
          {panel === "laws" && (
            <>
              <h2>Georgia Laws</h2>
              <p>Unannotated official indexes only. No Lexis editor notes and no pasted section text.</p>
              <div className="approvedChips">
                {lawTitles.map((row) => (
                  <button type="button" key={row.number} className={row.number === title.number ? "on" : ""} onClick={() => setTitleNumber(row.number)}>
                    Title {row.number} · {row.name}
                  </button>
                ))}
              </div>
              <div className="approvedTabs">
                <button type="button" className={codeTab ? "on" : ""} onClick={() => setCodeTab(true)}>Code</button>
                <button type="button" className={!codeTab ? "on" : ""} onClick={() => setCodeTab(false)}>Case Law</button>
              </div>
              {codeTab ? (
                <p>
                  <a href={title.codeIndexUrl}>Code Revision Commission</a>
                  {" · "}
                  <a href={UNANNOTATED_RELEASE_URL}>Unannotated electronic release</a>
                  {" · "}
                  <a href={CODE_REVISION_URL}>Official index</a>
                </p>
              ) : (
                <p>
                  <a href={title.caseLawIndexUrl}>Opinion index for Title {title.number}</a>
                  {" · "}
                  <a href={APPEALS_OPINIONS_URL}>Court of Appeals</a>
                </p>
              )}
              <label>
                Guest question
                <textarea value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="Ask without opening a private case" />
              </label>
              <button type="button" onClick={() => props.onAsk(`Title ${title.number} ${title.name}. ${question}`.trim())}>Ask on guest research</button>
            </>
          )}
          {panel === "forms" && (
            <>
              <h2>Legal Forms</h2>
              {formGroups.map((group) => (
                <p key={group.id}><a href={group.url}>{group.label} forms index</a> — {group.note}</p>
              ))}
            </>
          )}
          {panel === "court" && (
            <>
              <h2>Court Info</h2>
              {courtLinks.map((link) => <p key={link.url}><a href={link.url}>{link.title}</a></p>)}
              <p>Court pages are indexes, not a claim that a rule or opinion is current.</p>
            </>
          )}
          {panel === "tools" && (
            <>
              <h2>Legal Tools</h2>
              <p>Public tools open official rule and code indexes. Motion screening for a saved case stays login-only.</p>
              <p><a href={CODE_REVISION_URL}>Unannotated code index</a> · <a href="https://www.gasupreme.us/rules/">Supreme Court rules</a></p>
              <div className="ansActions">
                <button type="button" className="ansMaker" onClick={() => open("defenders")}>{t("publicDefenders", lang)}</button>
                <button type="button" className="ansMaker" onClick={() => open("pd")}>{t("pdProblems", lang)}</button>
              </div>
            </>
          )}
          {panel === "rights" && (
            <>
              <h2>Know Your Rights</h2>
              <p>Guest help stays on /public/rights-assistant. {SAFETY_NOTICE}</p>
              <div className="approvedChips">
                {rightsTopics.map((topic) => (
                  <button type="button" key={topic.id} onClick={() => props.onRights(topic.scenario)}>{topic.label}</button>
                ))}
              </div>
            </>
          )}
          {panel === "resources" && (
            <>
              <h2>Resources</h2>
              <p className="muted">{CITIZEN_DISCLAIMER}</p>
              <h3>Citizen Help</h3>
              <ul className="citizenHelpList">
                {CITIZEN_FEATURES.map((f) => (
                  <li key={f.id}>
                    <b>{f.title}</b>
                    <span> — {f.blurb}</span>
                    <div className="citizenHelpLinks">
                      {f.links.map((l) => (
                        <a key={l.url} href={l.url} target="_blank" rel="noreferrer">{l.label}</a>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>

              {resourceLinks.map((link) => <p key={link.url}><a href={link.url}>{link.title}</a></p>)}
            </>
          )}
          {panel === "emergency" && (
            <>
              <h2>Emergency Help</h2>
              <p>If someone is in immediate danger or needs medical help, call 911. Do not resist officers and do not lie.</p>
              <p><a href="https://www.georgialegalaid.org/">GeorgiaLegalAid.org</a></p>
            </>
          )}
          {panel === "ai" && (
            <>
              <div className="chatHead">
                <h2>AI Help</h2>
                {chat.length > 0 && (
                  <button type="button" className="chatFresh" onClick={startFresh}>Start fresh</button>
                )}
              </div>
              {carryLine && <p className="chatCarry">{carryLine}</p>}
              <div className="approvedChat" aria-live="polite" aria-busy={chatBusy}>
                {chat.length === 0 && !chatBusy && (
                  <p className="chatEmpty">Ask a Georgia legal question. Follow-ups build on what you asked before. Answers are information, not legal advice.</p>
                )}
                {chat.map((line, index) => (
                  <div key={line.id} className={line.role === "user" ? "chatMsg approvedUser" : "chatMsg approvedAssistant"}>
                    {line.role === "user" ? <p className="chatText">{line.text}</p> : <AnswerBody text={line.text} laws={line.laws} onAsk={chatBusy ? undefined : (q) => void askChat(q)} />}
                    {line.role === "assistant" && index === chat.length - 1 && !chatBusy && chat.some((r) => r.role === "user") && (
                      <div className="ansActions">
                        <button type="button" className="ansBuild" onClick={buildDefense}>
                          {isPlanAnswer(line.text) ? "Rebuild the case plan" : "Build a case plan"}
                        </button>
                        {line.caseStage && props.onOpenCase && (
                          <button type="button" className="ansMaker" onClick={() => props.onOpenCase?.(line.caseStage!, line.situation || lastSituation(chat))}>
                            Open My Case: draft these motions ›
                          </button>
                        )}
                        {(line.publicDefenderProblems || detectsPdProblem(line.situation || lastSituation(chat) || "")) && (
                          <button type="button" className="ansMaker" onClick={() => open("pd")}>
                            {t("pdProblems", lang)}
                          </button>
                        )}
                        {isPlanAnswer(line.text) && (
                          <button type="button" className="ansMaker" onClick={() => { setPrepType(""); open("prep"); }}>
                            {t("courtroomPrep", lang)}
                          </button>
                        )}
                        <button type="button" className="ansMaker" onClick={() => downloadPdf(isPlanAnswer(line.text) ? (line.text.split("\n")[0] || "Case plan") : "STANDALONE ASSISTANT answer", line.text, t("notice", lang))}>
                          {t("downloadPdf", lang)}
                        </button>
                        {isSupported() && voice !== "off" && (
                          <button type="button" className="ansMaker" onClick={() => {
                            if (speaking) { stop(); setSpeaking(false); return; }
                            setSpeaking(speak(line.text, voice, lang));
                          }}>{speaking ? t("stopReading", lang) : t("readAloud", lang)}</button>
                        )}
                      </div>
                    )}
                    {line.role === "assistant" && index === chat.length - 1 && !chatBusy && !!line.followUps?.length && (
                      <div className="ansChips" aria-label="Suggested follow-ups">
                        {line.followUps.slice(0, 3).map((q) => (
                          <button key={q} type="button" className={"ansChip" + (line.followUpWhy?.[q] ? " hasWhy" : "")} onClick={() => void askChat(q)}>
                            <span className="ansChipQ">{q}</span>
                            {line.followUpWhy?.[q] && <span className="ansChipWhy">{line.followUpWhy[q]}</span>}
                          </button>
                        ))}
                      </div>
                    )}
                    <button type="button" className="approvedChatDelete" aria-label="Delete this message" title="Delete this message" onClick={() => deleteLine(line)}>
                      Delete
                    </button>
                  </div>
                ))}
                {chatBusy && (
                  <div className="chatMsg approvedAssistant chatTyping" role="status" aria-label={stillWorking ? "Still working on your answer" : "Getting your answer"}>
                    <span /><span /><span />
                    {stillWorking && <p className="chatText">Still working on it — longer questions can take up to a minute.</p>}
                  </div>
                )}
                <div ref={chatEndRef} />
              </div>
              <div className="chatComposer">
                <label className="chatLabel" htmlFor="ai-help-question">Question</label>
                <textarea
                  ref={aiQuestionRef}
                  id="ai-help-question"
                  rows={2}
                  value={question}
                  onChange={(event) => setQuestion(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                      event.preventDefault();
                      void sendGuestChat();
                    }
                  }}
                  placeholder={chat.length ? "Ask a follow-up…" : "Example: what should I say if I am stopped?"}
                />
                <button type="button" onClick={sendGuestChat} disabled={chatBusy || !question.trim()}>Send</button>
              </div>
              {chatNotice && <p className="chatNotice">{chatNotice}</p>}
              {retryText && !chatBusy && (
                <button type="button" className="secondary" aria-label="Retry question" onClick={() => void askChat(retryText)}>Retry</button>
              )}
              <p className="chatNotice">{SAFETY_NOTICE}</p>
            </>
          )}
          {panel === "defenders" && (
            <PublicDefendersScreen lang={lang} onOpenProblems={() => open("pd")} />
          )}
          {panel === "pd" && (
            <PublicDefenderProblemsScreen
              lang={lang}
              onOpenDefenders={() => open("defenders")}
              onOpenMotions={() => { if (props.onOpenCase) props.onOpenCase("pretrial", lastSituation(chat) || "appointed counsel problem"); }}
            />
          )}
          {panel === "prep" && (
            <CourtroomPrepScreen
              caseType={prepType}
              lang={lang}
              speaking={speaking}
              onSpeakChange={setSpeaking}
              onDefense={(kind) => { void askChat(kind ? "Build a case plan for a " + kind + " case" : "Build a case plan"); open("ai"); }}
            />
          )}
          {panel === "paper" && (
            <PaperReaderScreen
              lang={lang}
              readPaper={props.readPaper}
              translatePaper={props.translatePaper}
              onDefense={(result) => {
                const situation = [result.document_type, result.summary, (result.charges_or_claims || []).join("; ")].filter(Boolean).join(". ");
                void askChat(situation ? "Build a case plan for this: " + situation : "Build a case plan");
                open("ai");
              }}
              onPrep={(kind) => { setPrepType(kind || ""); open("prep"); }}
            />
          )}
          {panel === "settings" && (
            <>
              <h2>{t("settings", lang)}</h2>
              <p>{props.signedIn ? "Signed in. Private cases remain login-only." : "Guest mode. Sign in only for My Cases and Case Analysis."}</p>
              <div className="settingChoices">
                <button type="button" className={dark ? "on" : ""} onClick={() => open("dark")}>Dark mode: {dark ? "on" : "off"}</button>
              </div>
              <div className="settingBlock">
                <h3>{t("language", lang)}</h3>
                <p className="muted">{t("languageHint", lang)}</p>
                <div className="settingChoices">
                  <button type="button" className={lang === "en" ? "on" : ""} onClick={() => { setLang("en"); setLangState("en"); }}>{t("english", lang)}</button>
                  <button type="button" className={lang === "es" ? "on" : ""} onClick={() => { setLang("es"); setLangState("es"); }}>{t("spanish", lang)}</button>
                </div>
                <p className="ansFootnote">{t("notice", lang)}</p>
              </div>
              <div className="settingBlock">
                <h3>{t("voice", lang)}</h3>
                <p className="muted">{t("voiceHint", lang)}</p>
                <div className="settingChoices">
                  {([["off", "voiceOff", ""], ["butler", "butler", "butlerHint"], ["nanny", "nanny", "nannyHint"]] as const).map(([id, label, hint]) => (
                    <button type="button" key={id} className={voice === id ? "on" : ""} onClick={() => { setVoice(id); setVoiceState(id); if (id === "off") { stop(); setSpeaking(false); } }}>
                      <strong>{t(label, lang)}</strong>
                      {hint && <small>{t(hint, lang)}</small>}
                    </button>
                  ))}
                </div>
              </div>
              <button type="button" className="feedbackEntry settingsFeedback" onClick={() => open("feedback")}>
                <strong>Send feedback</strong>
                <small>Help us improve the app.</small>
              </button>
            </>
          )}
          {panel === "feedback" && <FeedbackForm screen={panel} />}
          {panel === "dark" && <h2>Dark mode {dark ? "on" : "off"}</h2>}
          {panel === "loved" && (
            <>
              <h2>Help a loved one in custody</h2>
              <p className="muted">Official Georgia links for family and friends on the outside. You always pay on the official or vendor site; this app never takes payments.</p>
              <HelpLovedOne />
              <div className="ansActions">
                <button type="button" className="ansMaker" onClick={() => open("mycase")}>My Case: next steps for their case stage ›</button>
                <button type="button" className="ansMaker" onClick={() => open("defenders")}>{t("publicDefenders", lang)}</button>
              </div>
            </>
          )}
          {panel === "funny" && (
            <>
              <h2>Funny &amp; Weird Georgia Laws</h2>
              {props.funny}
            </>
          )}
        </div>
      )}
    </section>
  );
}
