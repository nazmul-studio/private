import { useMutation } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ArrowRight, Check } from "lucide-react";
import { useState, type FormEvent } from "react";

import { PageShell, pageHead } from "@/components/site/PageShell";
import { BUDGETS, contactSchema } from "@/lib/contact";
import { submitContact } from "@/lib/contact.functions";
import { Typed } from "@/components/site/Typed";

export const Route = createFileRoute("/contact")({
  head: () =>
    pageHead(
      "Contact — Nazmul Hasan",
      "Tell Nazmul Hasan about your project: brand identity, website or digital product.",
    ),
  component: Contact,
});

const fieldClass =
  "w-full border-0 border-b border-foreground/25 bg-transparent py-3 text-xl text-foreground placeholder:text-foreground/30 transition-colors focus:border-foreground focus:outline-hidden sm:text-2xl";
const labelClass = "block text-[11px] text-muted-foreground";

function Contact() {
  const send = useServerFn(submitContact);
  const [budget, setBudget] = useState<string>(BUDGETS[0]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const mutation = useMutation({ mutationFn: send });
  const sent = mutation.data?.ok === true;
  const failed = mutation.isError || mutation.data?.ok === false;

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (mutation.isPending) return;
    const form = new FormData(event.currentTarget);
    const text = (key: string) => {
      const value = form.get(key);
      return typeof value === "string" ? value : "";
    };
    const parsed = contactSchema.safeParse({
      name: text("name"),
      email: text("email"),
      company: text("company"),
      budget,
      message: text("message"),
      website: text("website"),
    });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "");
        if (!(key in next)) next[key] = issue.message;
      }
      setErrors(next);
      return;
    }
    setErrors({});
    mutation.mutate({ data: parsed.data });
  };

  return (
    <PageShell>
      <p className="eyebrow">
        <Typed text="Contact" />
      </p>
      <h1 className="font-display mt-2 text-[15vw] leading-[0.9] text-foreground sm:text-[9vw]">
        <Typed text="Let’s make something" delay={200} />
      </h1>

      <div className="relative mt-14 max-w-3xl">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-10 -left-20 h-72 w-[70%] rounded-full bg-foreground/10 blur-[100px]"
        />
        {sent ? (
          <div role="status" className="relative rounded-sm border border-border p-8 sm:p-12">
            <span className="flex size-10 items-center justify-center rounded-full bg-foreground text-background">
              <Check className="size-5" />
            </span>
            <p className="font-display mt-6 text-4xl text-foreground sm:text-5xl">Message sent</p>
            <p className="mt-3 text-sm text-muted-foreground">
              Thank you. Your message has been received.
            </p>
            <button
              type="button"
              onClick={() => mutation.reset()}
              className="mt-8 text-xs text-foreground underline underline-offset-4"
            >
              Send another message
            </button>
          </div>
        ) : (
          <form onSubmit={onSubmit} noValidate className="relative space-y-10">
            <div className="grid gap-10 sm:grid-cols-2">
              <div>
                <label htmlFor="name" className={labelClass}>
                  Your name
                </label>
                <input id="name" name="name" autoComplete="name" placeholder="Jane Doe" className={fieldClass} />
                <FieldError message={errors["name"]} />
              </div>
              <div>
                <label htmlFor="email" className={labelClass}>
                  Email
                </label>
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="jane@company.com"
                  className={fieldClass}
                />
                <FieldError message={errors["email"]} />
              </div>
            </div>

            <div>
              <label htmlFor="company" className={labelClass}>
                Company (optional)
              </label>
              <input id="company" name="company" autoComplete="organization" placeholder="Company name" className={fieldClass} />
            </div>

            <fieldset>
              <legend className={labelClass}>Budget</legend>
              <div className="mt-3 flex flex-wrap gap-2">
                {BUDGETS.map((option) => (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={budget === option}
                    onClick={() => setBudget(option)}
                    className={`rounded-full border px-4 py-2 text-xs transition-colors ${
                      budget === option
                        ? "border-foreground bg-foreground text-background"
                        : "border-foreground/25 text-foreground hover:border-foreground"
                    }`}
                  >
                    {option}
                  </button>
                ))}
              </div>
            </fieldset>

            <div>
              <label htmlFor="message" className={labelClass}>
                About the project
              </label>
              <textarea
                id="message"
                name="message"
                rows={4}
                placeholder="What are you building, and when do you need it?"
                className={`${fieldClass} resize-y`}
              />
              <FieldError message={errors["message"]} />
            </div>

            {/* Hidden from people; bots fill it in. */}
            <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />

            {failed && (
              <p role="alert" className="text-sm text-destructive">
                Your message could not be sent. Please try again.
              </p>
            )}

            <button
              type="submit"
              disabled={mutation.isPending}
              className="group inline-flex items-center gap-4 rounded-full bg-foreground py-2 pr-2 pl-6 text-sm font-medium text-background transition-opacity disabled:opacity-60"
            >
              {mutation.isPending ? "Sending…" : "Send message"}
              <span className="flex size-9 items-center justify-center rounded-full bg-background text-foreground transition-transform duration-300 group-hover:translate-x-0.5">
                <ArrowRight className="size-4" />
              </span>
            </button>
          </form>
        )}
      </div>
    </PageShell>
  );
}

function FieldError({ message }: { message: string | undefined }) {
  if (!message) return null;
  return (
    <p role="alert" className="mt-2 text-xs text-destructive">
      {message}
    </p>
  );
}
