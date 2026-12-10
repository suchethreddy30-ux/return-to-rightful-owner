import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { meQueryOptions } from "@/lib/me";
import { homeFor } from "@/lib/roles";

export const Route = createFileRoute("/_authenticated/welcome")({
  head: () => ({
    meta: [
      { title: "Add your photo — FindBack" },
      { name: "description", content: "Add one photo of your face so the desk can check it's you at pickup." },
      { property: "og:title", content: "Add your photo — FindBack" },
      { property: "og:description", content: "Add one photo of your face for pickup checks." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: WelcomePage,
});

function WelcomePage() {
  const { me } = Route.useRouteContext();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!file) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const save = useMutation({
    mutationFn: async (photo: File) => {
      const path = `${me.userId}/face`;
      const upload = await supabase.storage
        .from("face-photos")
        .upload(path, photo, { upsert: true, contentType: photo.type });
      if (upload.error) throw upload.error;
      const { error: saveError } = await supabase
        .from("profile_private")
        .upsert({ user_id: me.userId, face_photo_path: path, is_demo: me.isDemo });
      if (saveError) throw saveError;
    },
    onSuccess: async () => {
      // The route guard reads this cached entry, so update it before leaving the page.
      queryClient.setQueryData(meQueryOptions(me.userId).queryKey, { ...me, hasFacePhoto: true });
      void navigate({ to: homeFor(me.roles), replace: true });
    },
    onError: () => setError("The photo could not be saved. Try again."),
  });

  return (
    <div className="max-w-md">
      <p className="font-mono text-xs uppercase tracking-[0.16em] text-muted-foreground">One more step</p>
      <h1 className="mt-2 text-3xl">A photo of your face</h1>
      <p className="mt-3 text-muted-foreground">
        When you collect an item, the desk compares you with this photo. It's kept private and is
        never shown to finders or other students.
      </p>

      <div className="mt-6 border border-border bg-card p-4">
        {preview ? (
          <img
            src={preview}
            alt="Your photo"
            width={320}
            height={320}
            className="aspect-square w-40 border border-border object-cover"
          />
        ) : (
          <div className="flex aspect-square w-40 items-center justify-center border border-dashed border-border text-sm text-muted-foreground">
            No photo yet
          </div>
        )}
        <label htmlFor="face" className="mt-4 block text-sm font-medium">
          Take or choose a photo
        </label>
        <input
          id="face"
          type="file"
          accept="image/*"
          capture="user"
          className="mt-2 block w-full text-sm file:mr-3 file:rounded-sm file:border file:border-border file:bg-background file:px-3 file:py-1.5"
          onChange={(event) => {
            setError(null);
            const picked = event.target.files?.[0] ?? null;
            if (picked && picked.size > 5 * 1024 * 1024) {
              setError("That photo is over 5 MB. Pick a smaller one.");
              setFile(null);
              return;
            }
            setFile(picked);
          }}
        />
      </div>

      {error ? (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <Button
        size="lg"
        className="mt-5"
        disabled={!file || save.isPending}
        onClick={() => file && save.mutate(file)}
      >
        {save.isPending ? "Saving…" : "Save and continue"}
      </Button>
    </div>
  );
}
