import { useUi } from "@/i18n/ui";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { myOpenJobs, sendInvitation } from "@/lib/work.functions";
import { useAuth } from "@/hooks/use-auth";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { Send, Zap } from "lucide-react";

export function HireButtons({ freelancerId, name }: { freelancerId: string; name: string }) {
  const ui = useUi();
  const { user } = useAuth();
  if (!user) {
    return <Button asChild size="sm" className="gap-2"><Link to="/auth"><Zap className="h-4 w-4" />  {ui("Sign in to hire")}</Link></Button>;
  }
  if (user.id === freelancerId) return null;
  return (<><InviteDialog freelancerId={freelancerId} name={name} /><OfferDialog freelancerId={freelancerId} name={name} /></>);
}

function InviteDialog({ freelancerId, name }: { freelancerId: string; name: string }) {
  const ui = useUi();
  const jobsFn = useServerFn(myOpenJobs);
  const sendFn = useServerFn(sendInvitation);
  const [open, setOpen] = useState(false);
  const [jobId, setJobId] = useState("");
  const [message, setMessage] = useState("");
  const { data: jobs } = useQuery({ queryKey: ["my-open-jobs"], queryFn: () => jobsFn(), enabled: open });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm" variant="outline" className="gap-2"><Send className="h-4 w-4" />  {ui("Invite to job")}</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{ui("Invite")} {name}  {ui("to a job")}</DialogTitle>
          <DialogDescription>{ui("They'll be notified and can send you a proposal.")}</DialogDescription>
        </DialogHeader>
        {jobs && !jobs.length ? (
          <p className="text-sm text-muted-foreground">{ui("You have no open jobs.")} <Link to="/jobs/new" className="text-primary underline">{ui("Post a job")}</Link>  {ui("or use Hire now.")}</p>
        ) : (
          <div className="space-y-3">
            <div>
              <Label>{ui("Job")}</Label>
              <Select value={jobId} onValueChange={setJobId}>
                <SelectTrigger className="mt-1.5"><SelectValue placeholder={ui("Choose one of your open jobs")} /></SelectTrigger>
                <SelectContent>{(jobs ?? []).map((j) => <SelectItem key={j.id} value={j.id}>{j.title}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div><Label>{ui("Personal note (optional)")}</Label><Textarea className="mt-1.5" rows={3} value={message} onChange={(e) => setMessage(e.target.value)} /></div>
            <Button className="w-full" disabled={!jobId} onClick={async () => {
              try { await sendFn({ data: { kind: "invite", freelancer_id: freelancerId, job_id: jobId, message } }); toast.success(ui("Invitation sent")); setOpen(false); }
              catch (e: any) { toast.error(e?.message ?? ui("Failed")); }
            }}>{ui("Send invitation")}</Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function OfferDialog({ freelancerId, name }: { freelancerId: string; name: string }) {
  const ui = useUi();
  const sendFn = useServerFn(sendInvitation);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [amount, setAmount] = useState(0);
  const [days, setDays] = useState(7);
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm" className="gap-2"><Zap className="h-4 w-4" />  {ui("Hire now")}</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{ui("Send a direct offer to")} {name}</DialogTitle>
          <DialogDescription>{ui("If they accept, a contract starts right away. You fund the milestone into escrow before work begins.")}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div><Label>{ui("Project title")}</Label><Input className="mt-1.5" value={title} onChange={(e) => setTitle(e.target.value)} /></div>
          <div><Label>{ui("Scope of work")}</Label><Textarea className="mt-1.5" rows={4} value={message} onChange={(e) => setMessage(e.target.value)} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label>{ui("Price (USD)")}</Label><Input type="number" min={5} className="mt-1.5" value={amount || ""} onChange={(e) => setAmount(Number(e.target.value))} /></div>
            <div><Label>{ui("Delivery (days)")}</Label><Input type="number" min={1} className="mt-1.5" value={days} onChange={(e) => setDays(Number(e.target.value))} /></div>
          </div>
          <Button className="w-full" disabled={busy || title.trim().length < 3 || message.trim().length < 10 || amount < 5} onClick={async () => {
            setBusy(true);
            try { await sendFn({ data: { kind: "offer", freelancer_id: freelancerId, title, message, amount, delivery_days: days } }); toast.success(ui("Offer sent")); setOpen(false); }
            catch (e: any) { toast.error(e?.message ?? ui("Failed")); } finally { setBusy(false); }
          }}>{ui("Send offer · $")}{amount || 0}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
