import { useUi } from "@/i18n/ui";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { myPortfolio, addPortfolioItem, deletePortfolioItem, updateAvatar } from "@/lib/profiles.functions";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Trash2, Plus, ImageOff } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";

export function PortfolioManager({ avatarUrl }: { avatarUrl: string | null }) {
  const ui = useUi();
  const { user } = useAuth();
  const qc = useQueryClient();
  const listFn = useServerFn(myPortfolio);
  const addFn = useServerFn(addPortfolioItem);
  const delFn = useServerFn(deletePortfolioItem);
  const avatarFn = useServerFn(updateAvatar);

  const { data: items } = useQuery({ queryKey: ["my-portfolio"], queryFn: () => listFn() });
  const [form, setForm] = useState({ title: "", description: "", image_url: "", project_url: "" });
  const [uploadingImage, setUploadingImage] = useState(false);
  const [avatar, setAvatar] = useState(avatarUrl ?? "");

  const add = useMutation({
    mutationFn: () => addFn({ data: { title: form.title, description: form.description || null, image_url: form.image_url || "", project_url: form.project_url || null } }),
    onSuccess: () => {
      toast.success(ui("Work sample added"));
      setForm({ title: "", description: "", image_url: "", project_url: "" });
      qc.invalidateQueries({ queryKey: ["my-portfolio"] });
    },
    onError: (e: any) => toast.error(e?.message ?? ui("Could not add item")),
  });

  const remove = useMutation({
    mutationFn: (id: string) => delFn({ data: { id } }),
    onSuccess: () => { toast.success(ui("Removed")); qc.invalidateQueries({ queryKey: ["my-portfolio"] }); },
    onError: (e: any) => toast.error(e?.message ?? ui("Could not remove item")),
  });

  async function uploadPortfolioImage(file?: File) {
    if (!file) return;
    if (!user?.id) { toast.error(ui("Sign in to upload portfolio images.")); return; }
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      toast.error(ui("Use a JPG, PNG or WEBP image."));
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error(ui("Portfolio images must be 10 MB or smaller."));
      return;
    }
    setUploadingImage(true);
    try {
      const extension = file.type === "image/jpeg" ? "jpg" : file.type.split("/")[1];
      const path = `${user.id}/${crypto.randomUUID()}.${extension}`;
      const { data, error } = await supabase.storage.from("portfolio").upload(path, file, {
        cacheControl: "3600",
        upsert: false,
        contentType: file.type,
      });
      if (error) throw error;
      const { data: publicFile } = supabase.storage.from("portfolio").getPublicUrl(data.path);
      setForm((current) => ({ ...current, image_url: publicFile.publicUrl }));
      toast.success(ui("Portfolio image uploaded."));
    } catch (error: any) {
      toast.error(error?.message ?? ui("Could not upload portfolio image."));
    } finally {
      setUploadingImage(false);
    }
  }

  const saveAvatar = useMutation({
    mutationFn: () => avatarFn({ data: { avatar_url: avatar || "" } }),
    onSuccess: () => { toast.success(ui("Profile photo updated")); qc.invalidateQueries({ queryKey: ["me"] }); },
    onError: (e: any) => toast.error(e?.message ?? ui("Invalid image link")),
  });

  return (
    <div className="space-y-6">
      <Card className="p-6">
        <h2 className="font-display text-lg font-semibold">{ui("Profile photo")}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{ui("Paste a link to your photo — it appears on your public profile.")}</p>
        <div className="mt-4 flex items-end gap-3">
          {avatar ? (
            <img src={avatar} alt={ui("Profile photo preview")} className="h-16 w-16 rounded-full object-cover" />
          ) : (
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/15 text-primary">
              <ImageOff className="h-5 w-5" />
            </div>
          )}
          <div className="flex-1">
            <Label>{ui("Image URL")}</Label>
            <Input className="mt-1.5" value={avatar} onChange={(e) => setAvatar(e.target.value)} placeholder="https://…" />
          </div>
          <Button disabled={saveAvatar.isPending} onClick={() => saveAvatar.mutate()}>{ui("Save")}</Button>
        </div>
      </Card>

      <Card className="p-6">
        <h2 className="font-display text-lg font-semibold">{ui("Add a work sample")}</h2>
        <div className="mt-4 space-y-3">
          <div>
            <Label>{ui("Title")}</Label>
            <Input className="mt-1.5" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder={ui("Brand identity for Nile Coffee")} />
          </div>
          <div>
            <Label>{ui("Short description")}</Label>
            <Textarea className="mt-1.5" rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
          <div className="space-y-2">
            <Label>{ui("Project image")}</Label>
            <Input type="file" accept="image/jpeg,image/png,image/webp" disabled={uploadingImage} onChange={(e) => uploadPortfolioImage(e.target.files?.[0])} />
            <p className="text-xs text-muted-foreground">{ui("Upload a JPG, PNG or WEBP image up to 10 MB, or paste an existing image URL below.")}</p>
            <Input className="mt-1.5" value={form.image_url} onChange={(e) => setForm({ ...form, image_url: e.target.value })} placeholder="https://…" />
            {form.image_url && <img src={form.image_url} alt={ui("Project image preview")} className="h-36 w-full rounded-lg object-cover" />}
          </div>
          <div>
            <Label>{ui("Project link (optional)")}</Label>
            <Input className="mt-1.5" type="url" value={form.project_url} onChange={(e) => setForm({ ...form, project_url: e.target.value })} placeholder="https://…" />
          </div>
          <Button className="gap-2" disabled={!form.title.trim() || add.isPending || uploadingImage} onClick={() => add.mutate()}>
            <Plus className="h-4 w-4" /> {uploadingImage ? ui("Uploading image…") : add.isPending ? ui("Adding…") : ui("Add work sample")}
          </Button>
        </div>
      </Card>

      <Card className="p-6">
        <h2 className="font-display text-lg font-semibold">{ui("Your portfolio")}</h2>
        {items?.length ? (
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {items.map((p) => (
              <div key={p.id} className="overflow-hidden rounded-lg border border-border/60 bg-muted/20">
                {p.image_url ? (
                  <img src={p.image_url} alt={p.title} loading="lazy" className="h-36 w-full object-cover" />
                ) : (
                  <div className="flex h-36 items-center justify-center bg-muted/40 text-muted-foreground"><ImageOff className="h-6 w-6" /></div>
                )}
                <div className="flex items-start justify-between gap-2 p-3">
                  <div>
                    <div className="text-sm font-semibold">{p.title}</div>
                    {p.description && <p className="mt-1 text-xs text-muted-foreground">{p.description}</p>}
                    {p.project_url && <a href={p.project_url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center text-xs font-medium text-primary hover:underline">{ui("View project")}</a>}
                  </div>
                  <Button variant="ghost" size="icon" aria-label={ui("Remove work sample")} onClick={() => remove.mutate(p.id)}>
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">{ui("No work samples yet.")}</p>
        )}
      </Card>
    </div>
  );
}
