import { useEffect, useState } from "react";
import { Clock3, Play } from "lucide-react";

import { useI18n } from "@/lib/i18n";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

export function ProductTourDialog() {
  const { t } = useI18n();
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  return (
    <Dialog>
      <DialogTrigger asChild>
        <button
          type="button"
          disabled={!mounted}
          className="group relative block w-full overflow-hidden rounded-3xl border border-white/20 bg-black text-white shadow-2xl focus-visible:outline focus-visible:outline-4 focus-visible:outline-white"
          aria-label={`${t("hero.video.title")}. ${t("hero.play")}.`}
        >
          <img
            src="/media/haccora-product-tour-poster.jpg"
            width="1280"
            height="720"
            alt=""
            fetchPriority="high"
            className="aspect-video w-full object-cover motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-hover:scale-105"
          />
          <span className="absolute inset-x-0 bottom-0 flex items-center gap-4 bg-gradient-to-t from-black via-black/80 to-transparent p-5 pt-14 text-left md:p-7 md:pt-16">
            <span className="grid size-12 shrink-0 place-items-center rounded-full bg-[#c8102e] shadow-lg">
              <Play size={21} fill="currentColor" aria-hidden="true" />
            </span>
            <span>
              <span className="block font-bold text-base sm:text-xl">{t("hero.video.title")}</span>
              <span className="mt-1 flex items-center gap-2 text-sm text-white">
                <Clock3 size={14} aria-hidden="true" />
                {t("hero.video.duration")} · {t("hero.play")}
              </span>
            </span>
          </span>
        </button>
      </DialogTrigger>
      <DialogContent className="max-h-[94dvh] w-[calc(100%-1.5rem)] max-w-5xl overflow-y-auto border-white/10 bg-[#0d0d0d] p-3 text-white shadow-2xl sm:p-5">
        <DialogHeader className="pr-8 text-left">
          <DialogTitle className="text-lg font-black sm:text-xl">
            {t("hero.video.modalTitle")}
          </DialogTitle>
          <DialogDescription className="text-xs leading-relaxed text-white/65 sm:text-sm">
            {t("hero.video.description")}
          </DialogDescription>
        </DialogHeader>
        <video
          controls
          playsInline
          ref={(node) => {
            if (node) void node.play().catch(() => {});
          }}
          preload="metadata"
          poster="/media/haccora-product-tour-poster.jpg"
          className="aspect-video w-full rounded-xl border border-white/10 bg-black shadow-[0_24px_70px_rgba(0,0,0,0.4)]"
          aria-label={t("hero.video.modalTitle")}
        >
          <source src="/media/haccora-product-tour.mp4" type="video/mp4" />
          <track
            default
            kind="captions"
            src="/media/haccora-product-tour.en.vtt"
            srcLang="en-GB"
            label="English"
          />
          {t("hero.video.unsupported")}
        </video>
        <a
          href="/media/haccora-product-tour.mp4"
          className="inline-flex min-h-11 items-center text-sm underline"
        >
          Open video in a new player
        </a>
        <details className="rounded-xl border border-white/10 bg-white/[0.04] p-3 text-xs text-white/75 sm:text-sm">
          <summary className="cursor-pointer font-bold text-white">
            {t("hero.video.transcriptTitle")}
          </summary>
          <p className="mt-2 leading-relaxed">{t("hero.video.transcript")}</p>
        </details>
      </DialogContent>
    </Dialog>
  );
}
