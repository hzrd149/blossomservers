import {
  Check,
  Circle,
  CircleCheck,
  CircleHelp,
  CreditCard,
  Ellipsis,
  LoaderCircle,
  LockKeyhole,
  Server,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { ISigner } from "applesauce-signers";
import { checkUploadAccess, type AccessResult, type AccessStep } from "@/services/upload-access";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "./ui/dialog";

const steps: { id: AccessStep; label: string }[] = [
  { id: "discovery", label: "Check server support" },
  { id: "signature", label: "Approve in your signer" },
  { id: "check", label: "Check upload permission" },
];
const resultStyles = {
  allowed: { icon: CircleCheck, color: "text-emerald-600 dark:text-emerald-400" },
  payment: { icon: CreditCard, color: "text-amber-600 dark:text-amber-400" },
  denied: { icon: LockKeyhole, color: "text-destructive" },
  unknown: { icon: CircleHelp, color: "text-muted-foreground" },
};

export function ServerActions({ url, account }: { url: string; account: Pick<ISigner, "signEvent"> }) {
  const menu = useRef<HTMLDetailsElement>(null);
  const trigger = useRef<HTMLElement>(null);
  const controller = useRef<AbortController | null>(null);
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<AccessStep>("discovery");
  const [result, setResult] = useState<AccessResult>();
  const activeIndex = steps.findIndex(({ id }) => id === step);
  const appearance = result && resultStyles[result.kind];
  useEffect(() => () => controller.current?.abort(), []);

  async function check() {
    if (menu.current) menu.current.open = false;
    setOpen(true);
    setStep("discovery");
    setResult(undefined);
    const current = new AbortController();
    controller.current = current;
    try {
      const response = await checkUploadAccess(url, account, current.signal, setStep);
      if (!current.signal.aborted) setResult(response);
    } catch (error) {
      if (!current.signal.aborted)
        setResult({
          kind: "unknown",
          title: "Access unconfirmed",
          reason: error instanceof Error ? error.message : String(error),
        });
    }
  }

  return (
    <>
      <details
        ref={menu}
        className="relative"
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.currentTarget.open = false;
            trigger.current?.focus();
          }
        }}
      >
        <Button asChild variant="outline" size="sm">
          <summary ref={trigger} aria-label="More server actions" className="cursor-pointer list-none">
            <Ellipsis size={16} />
          </summary>
        </Button>
        <div className="absolute right-0 z-10 mt-1 rounded-md border bg-background p-1 shadow-md">
          <Button variant="ghost" size="sm" onClick={check}>
            Check upload access
          </Button>
        </div>
      </details>
      <Dialog
        open={open}
        onOpenChange={(value) => {
          if (!value) controller.current?.abort();
          setOpen(value);
        }}
      >
        <DialogContent
          className="w-[calc(100%-2rem)] max-w-sm rounded-lg"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            trigger.current?.focus();
          }}
        >
          <DialogHeader className="pr-6 text-left">
            <DialogTitle>Upload access</DialogTitle>
            <DialogDescription className="flex items-center gap-2">
              <Server size={14} className="shrink-0" /> <span className="break-all">{new URL(url).host}</span>
            </DialogDescription>
          </DialogHeader>
          <div role="status" aria-atomic="true">
            {result && appearance ? (
              <div className="flex items-start gap-3 rounded-lg border bg-muted/40 p-4">
                <appearance.icon aria-hidden size={24} className={`shrink-0 ${appearance.color}`} />
                <div className="min-w-0">
                  <p className="font-semibold">{result.title}</p>
                  {result.reason && <p className="mt-1 max-h-24 overflow-auto break-words text-sm">{result.reason}</p>}
                  {result.status && <p className="mt-1 text-xs text-muted-foreground">HTTP {result.status}</p>}
                </div>
              </div>
            ) : (
              <ol className="space-y-3 rounded-lg border p-4">
                {steps.map(({ id, label }, index) => {
                  const Icon = index < activeIndex ? Check : index === activeIndex ? LoaderCircle : Circle;
                  return (
                    <li
                      key={id}
                      aria-current={id === step ? "step" : undefined}
                      className={`flex items-center gap-3 text-sm ${id === step ? "font-semibold" : "text-muted-foreground"}`}
                    >
                      <Icon aria-hidden size={16} className={id === step ? "motion-safe:animate-spin" : ""} />
                      {label}
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
          <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>32-byte test · No file uploaded</span>
            {result && (
              <Button variant="outline" size="sm" onClick={check}>
                Check again
              </Button>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
