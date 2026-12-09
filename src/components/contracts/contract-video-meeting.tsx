import { useUi } from "@/i18n/ui";
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Video, VideoOff, PhoneCall, PhoneOff, Loader2, ShieldCheck } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  createContractVideoMeeting,
  endContractVideoMeeting,
  getActiveContractVideoMeeting,
  joinContractVideoMeeting,
} from "@/lib/contracts.functions";
import { toast } from "sonner";

declare global {
  interface Window {
    DailyIframe?: {
      createFrame: (container: HTMLElement, options: Record<string, unknown>) => {
        join: (options: { url: string; token: string }) => Promise<void>;
        leave: () => Promise<void>;
        destroy: () => void;
        on: (event: string, callback: () => void) => void;
      };
    };
  }
}

let dailyScriptPromise: Promise<void> | null = null;
function loadDailyScript() {
  if (window.DailyIframe) return Promise.resolve();
  if (!dailyScriptPromise) {
    dailyScriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://unpkg.com/@daily-co/daily-js@0.95.0";
      script.async = true;
      script.onload = () => window.DailyIframe ? resolve() : reject(new Error("Video service did not initialize."));
      script.onerror = () => reject(new Error("Could not load the video meeting interface."));
      document.head.appendChild(script);
    }).catch((error) => {
      dailyScriptPromise = null;
      throw error;
    });
  }
  return dailyScriptPromise;
}

export function ContractVideoMeeting({ contractId }: { contractId: string }) {
  const ui = useUi();
  const queryClient = useQueryClient();
  const containerRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<ReturnType<NonNullable<Window["DailyIframe"]>["createFrame"]> | null>(null);
  const [busy, setBusy] = useState(false);
  const [inCall, setInCall] = useState(false);
  const getMeetingFn = useServerFn(getActiveContractVideoMeeting);
  const createFn = useServerFn(createContractVideoMeeting);
  const joinFn = useServerFn(joinContractVideoMeeting);
  const endFn = useServerFn(endContractVideoMeeting);
  const { data: meeting, isLoading, isError } = useQuery({
    queryKey: ["contract-video-meeting", contractId],
    queryFn: () => getMeetingFn({ data: { contract_id: contractId } }),
    refetchInterval: 30_000,
  });

  useEffect(() => () => {
    const frame = frameRef.current;
    frameRef.current = null;
    if (frame) {
      void frame.leave().catch(() => undefined).finally(() => frame.destroy());
    }
  }, []);

  async function enterMeeting(meetingId: string) {
    if (!containerRef.current) return;
    setBusy(true);
    try {
      const access = await joinFn({ data: { meeting_id: meetingId } });
      await loadDailyScript();
      if (!window.DailyIframe) throw new Error("Video service is unavailable.");
      const frame = window.DailyIframe.createFrame(containerRef.current, {
        iframeStyle: { width: "100%", height: "min(72vh, 720px)", border: "0", borderRadius: "16px" },
        showLeaveButton: true,
        showFullscreenButton: true,
        lang: document.documentElement.lang === "ar" ? "ar" : "en",
      });
      frameRef.current = frame;
      frame.on("left-meeting", () => {
        setInCall(false);
        frame.destroy();
        if (frameRef.current === frame) frameRef.current = null;
      });
      await frame.join({ url: access.room_url, token: access.token });
      setInCall(true);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : ui("Could not join the video meeting."));
      const frame = frameRef.current;
      frameRef.current = null;
      if (frame) frame.destroy();
    } finally {
      setBusy(false);
    }
  }

  async function startMeeting() {
    setBusy(true);
    try {
      const created = await createFn({ data: { contract_id: contractId } });
      await queryClient.invalidateQueries({ queryKey: ["contract-video-meeting", contractId] });
      toast.success(ui("Private meeting created."));
      await enterMeeting(created.id);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : ui("Could not start the video meeting."));
      setBusy(false);
    }
  }

  async function endMeeting() {
    if (!meeting) return;
    setBusy(true);
    try {
      if (frameRef.current) {
        await frameRef.current.leave().catch(() => undefined);
        frameRef.current.destroy();
        frameRef.current = null;
        setInCall(false);
      }
      await endFn({ data: { meeting_id: meeting.id } });
      await queryClient.invalidateQueries({ queryKey: ["contract-video-meeting", contractId] });
      toast.success(ui("Meeting ended."));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : ui("Could not end the meeting."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="mt-6 overflow-hidden p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><Video className="h-5 w-5" /></span>
          <div>
            <h2 className="font-display text-lg font-semibold">{ui("Video meeting")}</h2>
            <p className="mt-1 max-w-xl text-sm text-muted-foreground">{ui("Meet privately with the other person on this contract, without leaving TRINE.")}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {!meeting && !isLoading && (
            <Button size="sm" disabled={busy || isError} onClick={startMeeting}>
              {busy ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : <Video className="me-2 h-4 w-4" />}
              {ui("Start meeting")}
            </Button>
          )}
          {meeting && !inCall && (
            <Button size="sm" disabled={busy} onClick={() => enterMeeting(meeting.id)}>
              {busy ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : <PhoneCall className="me-2 h-4 w-4" />}
              {ui("Join meeting")}
            </Button>
          )}
          {meeting && (
            <Button size="sm" variant="outline" disabled={busy} onClick={endMeeting}>
              <PhoneOff className="me-2 h-4 w-4" />{ui("End meeting")}
            </Button>
          )}
        </div>
      </div>
      <div className="mt-4 flex items-center gap-2 text-xs text-muted-foreground">
        <ShieldCheck className="h-4 w-4 text-primary" />
        {ui("Private access for the two contract participants. Recording is disabled.")}
        {meeting && <span className="ms-auto">{ui("Expires")} {new Date(meeting.expires_at).toLocaleTimeString()}</span>}
      </div>
      {isLoading && <p className="mt-4 text-sm text-muted-foreground">{ui("Checking meeting availability…")}</p>}
      {isError && <p className="mt-4 text-sm text-destructive">{ui("Could not check meeting availability. Refresh the page to try again.")}</p>}
      {meeting && <div ref={containerRef} className="mt-5 overflow-hidden rounded-2xl bg-muted/30" />}
      {inCall && <p className="mt-3 flex items-center gap-2 text-xs text-muted-foreground"><VideoOff className="h-3.5 w-3.5" />{ui("Use the in-call controls to leave. The meeting stays open until someone ends it or it expires.")}</p>}
    </Card>
  );
}
