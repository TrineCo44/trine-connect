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
  Copy, RotateCcw, WandSparkles,
} from "lucide-react";

const TRINE_MARK = "data:image/webp;base64,B64";

type Mode = "chat" | "job" | "proposal" | "profile" | "budget";
type ChatMessage = { role: "user" | "assistant"; content: string };

const MODES: { id: Mode; label: string; icon: typeof Sparkles; prompt: string }[] = [
  { id: "chat", label: "Ask anything", icon: MessageCircle, prompt: "Ask TRINE AI anything about freelancing..." },
  { id: "job", label: "Create a job", icon: BriefcaseBusiness, prompt: "Describe the person you need, the work, and the result you expect..." },
  { id: "proposal", label: "Write a proposal", icon: FileText, prompt: "Paste the job description and share your real skills and relevant experience..." },
  { id: "profile", label: "Improve my profile", icon: UserRound, prompt: "Paste your current profile or service description and tell me what you want to improve..." },
  { id: "budget", label: "Estimate a project", icon: Calculator, prompt: "Describe the project, deliverables, complexity, and deadline..." },
];

export function TrineAiAssistant() {
  const ui = useUi();
  const { i18n } = useTranslation();
  const askAi = useServerFn(askTrineAi);
  const loadUsage = useServerFn(getTrineAiUsage);
  const [open, setOpen] = useState(false);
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
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          type="button"
          size="icon"
          aria-label={ui("Open TRINE AI assistant")}
          title={ui("TRINE AI")}
          className="fixed bottom-6 right-6 z-[60] h-14 w-14 rounded-full border-2 border-white/90 bg-white p-1.5 text-primary shadow-[0_0_0_4px_rgba(34,197,94,0.16),0_0_24px_rgba(34,197,94,0.72)] transition-all duration-200 hover:scale-110 hover:bg-white hover:shadow-[0_0_0_5px_rgba(34,197,94,0.22),0_0_30px_rgba(34,197,94,0.9)] focus-visible:ring-4 focus-visible:ring-green-400/50"
        >
          <img src={TRINE_MARK} alt="" className="h-full w-full rounded-full object-cover" />
        </Button>
      </DialogTrigger>
      <DialogContent className="flex h-[min(88vh,760px)] w-[calc(100vw-1rem)] max-w-3xl flex-col gap-0 overflow-hidden rounded-2xl border-border p-0 sm:w-[calc(100vw-3rem)]">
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
