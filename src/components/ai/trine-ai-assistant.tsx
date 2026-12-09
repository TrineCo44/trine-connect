import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useTranslation } from "@/i18n/use-translation";
import { useUi } from "@/i18n/ui";
import { askTrineAi, getTrineAiUsage } from "@/lib/ai.functions";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import {
  Sparkles, Send, BriefcaseBusiness, FileText, UserRound, Calculator, MessageCircle,
  Copy, RotateCcw, WandSparkles, Maximize2, Minimize2,
} from "lucide-react";

const TRINE_MARK = "data:image/webp;base64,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";

type Mode = "chat" | "job" | "proposal" | "profile" | "budget";
type ChatMessage = { role: "user" | "assistant"; content: string };

const MODES: { id: Mode; label: string; icon: typeof Sparkles; prompt: string }[] = [
  { id: "chat", label: "Ask anything", icon: MessageCircle, prompt: "Ask TRINE AI anything about freelancing..." },
  { id: "job", label: "Create a job", icon: BriefcaseBusiness, prompt: "Describe the person you need, the work, and the result you expect..." },
  { id: "proposal", label: "Write a proposal", icon: FileText, prompt: "Paste the job description and share your real skills and relevant experience..." },
  { id: "profile", label: "Improve my profile", icon: UserRound, prompt: "Paste your current profile or service description and tell me what you want to improve..." },
  { id: "budget", label: "Estimate a project", icon: Calculator, prompt: "Describe the project, deliverables, complexity, and deadline..." },
];

export function TrineAiAssistant({ hasMobileNav = false }: { hasMobileNav?: boolean }) {
  const ui = useUi();
  const { i18n } = useTranslation();
  const askAi = useServerFn(askTrineAi);
  const loadUsage = useServerFn(getTrineAiUsage);
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [mode, setMode] = useState<Mode>("chat");
  const [draft, setDraft] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [usage, setUsage] = useState<{ plan_name: string; credits_remaining: number; credits_limit: number } | null>(null);
  const language = (i18n.language || "en").split("-")[0];
  const selectedMode = useMemo(() => MODES.find((item) => item.id === mode) ?? MODES[0], [mode]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    loadUsage().then((result) => {
      if (active) setUsage(result);
    }).catch((error) => {
      console.error("[TRINE AI] Could not refresh credits:", error);
    });
    return () => { active = false; };
  }, [open, loadUsage]);

  const send = async () => {
    const message = draft.trim();
    if (!message || loading) return;
    const nextMessages: ChatMessage[] = [...messages, { role: "user", content: message }];
    setMessages(nextMessages);
    setDraft("");
    setLoading(true);
    try {
      const result = await askAi({
        data: {
          mode,
          message,
          language: language === "ar" || language === "fr" ? language : "en",
          history: messages.slice(-10),
        },
      });
      setMessages((current) => [...current, { role: "assistant", content: result.answer }]);
      if (result.usage) setUsage(result.usage);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : ui("TRINE AI couldn't complete that request. Please try again.");
      toast.error(errorMessage);
      setMessages((current) => current.filter((item, index) => !(index === current.length - 1 && item.role === "user" && item.content === message)));
    } finally {
      setLoading(false);
    }
  };

  const copyAnswer = async (content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      toast.success(ui("Copied to clipboard"));
    } catch {
      toast.error(ui("Could not copy the answer"));
    }
  };

  const resetChat = () => {
    setMessages([]);
    setDraft("");
  };

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => { setOpen(nextOpen); if (!nextOpen) setExpanded(false); }} modal={false}>
      <DialogTrigger asChild>
        <Button
          type="button"
          size="icon"
          aria-label={ui("Open TRINE AI assistant")}
          title={ui("TRINE AI")}
          className={`fixed ${hasMobileNav ? "bottom-[calc(5.5rem+env(safe-area-inset-bottom))] md:bottom-6" : "bottom-6"} end-6 z-[60] h-14 w-14 rounded-full border-2 border-primary/30 bg-card p-1.5 text-primary shadow-lg transition-all duration-200 hover:scale-105 hover:bg-card focus-visible:ring-4 focus-visible:ring-ring/50 data-[state=open]:invisible data-[state=open]:pointer-events-none`}
        >
          <img src={TRINE_MARK} alt="" className="h-full w-full rounded-full object-cover" />
        </Button>
      </DialogTrigger>
      <DialogContent
        overlayClassName="pointer-events-none bg-transparent"
        className={`fixed bottom-[calc(6rem+env(safe-area-inset-bottom))] right-4 left-auto top-auto z-[70] flex max-h-[calc(100dvh-7rem)] ${expanded ? "h-[min(82vh,800px)] w-[min(900px,calc(100vw-2rem))]" : "h-[min(650px,78vh)] w-[min(390px,calc(100vw-2rem))]"} translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden rounded-2xl border-border bg-background p-0 shadow-2xl sm:bottom-6 sm:right-6`}
      >
        <DialogHeader className="border-b border-border bg-gradient-to-r from-primary/10 via-background to-accent/40 px-5 py-4 pe-12 text-start">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-soft">
              <Sparkles className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <DialogTitle className="font-display text-xl font-bold text-primary">{ui("TRINE AI")}</DialogTitle>
              <DialogDescription>{ui("Your freelance assistant, built into TRINE.")}</DialogDescription>
            </div>
            <div className="ms-auto hidden items-center gap-1 rounded-full border border-primary/15 bg-background/80 px-3 py-1 text-xs font-medium text-primary sm:flex">
              <WandSparkles className="h-3.5 w-3.5" /> {ui("Work smarter")}
            </div>
          </div>
        </DialogHeader>

        <div className="border-b border-border px-4 py-3">
          <Tabs value={mode} onValueChange={(value) => setMode(value as Mode)}>
            <TabsList className="grid h-auto w-full grid-cols-2 gap-1 sm:grid-cols-5">
              {MODES.map((item) => {
                const Icon = item.icon;
                return (
                  <TabsTrigger key={item.id} value={item.id} className="min-h-10 gap-1.5 px-2 text-xs">
                    <Icon className="h-3.5 w-3.5" />
                    <span>{ui(item.label)}</span>
                  </TabsTrigger>
                );
              })}
            </TabsList>
          </Tabs>
          <p className="mt-2 text-xs text-muted-foreground">{ui("Choose a tool, describe what you need, and TRINE AI will prepare a draft or practical guidance.")}</p>
          {usage && (
            <div className="mt-3 rounded-xl border border-border bg-muted/30 px-3 py-2.5">
              <div className="flex items-center justify-between gap-3 text-xs">
                <span className="font-medium text-foreground">{ui(usage.plan_name)} · {ui("Monthly AI allowance")}</span>
                <span className="tabular-nums text-muted-foreground">{ui("{{remaining}} AI credits left this month", { remaining: usage.credits_remaining })}</span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${usage.credits_limit > 0 ? Math.max(0, Math.min(100, (usage.credits_remaining / usage.credits_limit) * 100)) : 0}%` }} />
              </div>
            </div>
          )}
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto bg-muted/20 px-4 py-4">
          {messages.length === 0 ? (
            <div className="mx-auto flex max-w-lg flex-col items-center py-7 text-center">
              <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <Sparkles className="h-7 w-7" />
              </div>
              <h3 className="font-display text-xl font-semibold text-foreground">{ui("What can we help you build today?")}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{ui("Start with a short description. You can review and edit every result before using it.")}</p>
              <div className="mt-5 grid w-full gap-2 sm:grid-cols-2">
                {MODES.filter((item) => item.id !== "chat").map((item) => {
                  const Icon = item.icon;
                  return (
                    <button key={item.id} type="button" onClick={() => setMode(item.id)} className="flex min-h-12 items-center gap-3 rounded-xl border border-border bg-background px-3 py-2 text-start text-sm font-medium transition hover:border-primary/40 hover:bg-accent">
                      <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary"><Icon className="h-4 w-4" /></span>
                      {ui(item.label)}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : messages.map((item, index) => (
            <div key={index} className={item.role === "user" ? "ms-auto max-w-[88%]" : "me-auto max-w-[94%]"}>
              <div className={item.role === "user" ? "rounded-2xl rounded-ee-sm bg-primary px-4 py-3 text-sm text-primary-foreground shadow-soft" : "rounded-2xl rounded-es-sm border border-border bg-card px-4 py-3 text-sm text-foreground shadow-soft"}>
                <div className="whitespace-pre-wrap break-words leading-7">{item.content}</div>
              </div>
              {item.role === "assistant" && (
                <div className="mt-1 flex justify-end">
                  <Button type="button" variant="ghost" size="sm" className="h-8 text-xs" onClick={() => void copyAnswer(item.content)}>
                    <Copy className="h-3.5 w-3.5" /> {ui("Copy")}
                  </Button>
                </div>
              )}
            </div>
          ))}
          {loading && (
            <div className="me-auto flex items-center gap-2 rounded-2xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
              <span className="flex gap-1"><i className="h-1.5 w-1.5 animate-bounce rounded-full bg-primary" /><i className="h-1.5 w-1.5 animate-bounce rounded-full bg-primary [animation-delay:120ms]" /><i className="h-1.5 w-1.5 animate-bounce rounded-full bg-primary [animation-delay:240ms]" /></span>
              {ui("TRINE AI is thinking...")}
            </div>
          )}
        </div>

        <div className="border-t border-border bg-background p-3 sm:p-4">
          <div className="flex items-end gap-2">
            <Textarea
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  void send();
                }
              }}
              placeholder={ui(selectedMode.prompt)}
              rows={2}
              maxLength={8_000}
              disabled={loading}
              className="max-h-36 min-h-12 resize-y rounded-xl bg-background text-sm"
            />
            <Button type="button" onClick={() => void send()} disabled={!draft.trim() || loading} className="h-12 w-12 shrink-0 rounded-xl px-0" aria-label={ui("Send message")}>
              <Send className="h-4 w-4" />
            </Button>
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
            <span>{ui("AI can make mistakes. Review drafts before using them.")}</span>
            <div className="flex items-center gap-2">
              {messages.length > 0 && (
                <Button type="button" variant="ghost" size="sm" onClick={resetChat} className="h-8 px-2 text-xs">
                  <RotateCcw className="h-3 w-3" /> {ui("New chat")}
                </Button>
              )}
              <span>{ui("Your messages are not saved in TRINE chat history.")}</span>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
