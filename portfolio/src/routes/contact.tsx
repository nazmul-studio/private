import { useMutation } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ArrowRight, Check } from "lucide-react";
import { useState, type FormEvent } from "react";

import { PageShell, pageHead } from "@/components/site/PageShell";
import { BUDGETS, contactSchema } from "@/lib/contact";
import { submitContact } from "@/lib/contact.functions";
import { CONTENT } from "@/lib/content";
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

// Fields and their order come from the admin panel. Added fields are sent inside the message.
type Field = { id: string; title: string; long?: boolean; required?: boolean };
const DEFAULT_FIELDS: Field[] = [
  { id: "name", title: "Your name" },
  { id: "email", title: "Email" },
  { id: "company", title: "Company (optional)" },
  { id: "budget", title: "Budget" },
  { id: "message", title: "About the project" },
];
const PLACEHOLDERS: Record<string, string> = {
  name: "Jane Doe",
  email: "jane@company.com",
  company: "Company name",
  message: "What are you building, and when do you need it?",
};

function fields(): Field[] {
  const saved = (CONTENT as unknown as { form?: Field[] }).form;
  const list = saved ? [...saved] : [...DEFAULT_FIELDS];
  // The form cannot be sent without these three.
  for (const field of DEFAULT_FIELDS) {
    if (["name", "email", "message"].includes(field.id) && !list.some((f) => f.id === field.id)) list.push(field);
  }
  return list;
}

function Contact() {
  const send = useServerFn(submitContact);
  const [budget, setBudget] = useState<string>(BUDGETS[0]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const mutation = useMutation({ mutationFn: send });
  const sent = mutation.data?.ok === true;
  const failed = mutation.isError || mutation.data?.ok === false;
  const list = fields();

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (mutation.isPending) return;
    const form = new FormData(event.currentTarget);
    const text = (key: string) => {
      const value = form.get(key);
      return typeof value === "string" ? value : "";
    };
    const values = {
      name: text("name"),
      email: text("email"),
      company: text("company"),
      budget,
      message: text("message"),
      website: text("website"),
    };
    const next: Record<string, string> = {};
    const added = list.filter((f) => !DEFAULT_FIELDS.some((d) => d.id === f.id));
    for (const f of added) if (f.required && !text(f.id).trim()) next[f.id] = "This field is required";
    let parsed = contactSchema.safeParse(values);
    if (parsed.success) {
      const extra = added.filter((f) => text(f.id).trim()).map((f) => `${f.title}: ${text(f.id).trim()}`);
      if (extra.length) parsed = contactSchema.safeParse({ ...values, message: [values.message, ...extra].join("\n") });
    }
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "");
        if (!(key in next)) next[key] = issue.message;
      }
    }
    setErrors(next);
    if (!parsed.success || Object.keys(next).length) return;
    mutation.mutate({ data: parsed.data });
  };

  const renderField = (field: Field) => {
    if (field.id === "budget") {
      return (
        <fieldset key={field.id} className="sm:col-span-2">
          <legend className={labelClass}>{field.title}</legend>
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
      );
    }
    const large = field.id === "message" || field.long;
    return (
      <div key={field.id} className={large ? "sm:col-span-2" : ""}>
        <label htmlFor={field.id} className={labelClass}>
          {field.title}
        </label>
        {large ? (
          <textarea id={field.id} name={field.id} rows={4} placeholder={PLACEHOLDERS[field.id] ?? ""} className={`${fieldClass} resize-y`} />
        ) : (
          <input
            id={field.id}
            name={field.id}
            type={field.id === "email" ? "email" : "text"}
            autoComplete={field.id === "company" ? "organization" : field.id === "name" || field.id === "email" ? field.id : "off"}
            placeholder={PLACEHOLDERS[field.id] ?? ""}
            className={fieldClass}
          />
        )}
        <FieldError message={errors[field.id]} />
      </div>
    );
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
            <div className="grid gap-10 sm:grid-cols-2">{list.map(renderField)}</div>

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
