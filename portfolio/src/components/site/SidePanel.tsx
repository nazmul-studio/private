import * as Dialog from "@radix-ui/react-dialog";
import { Link } from "@tanstack/react-router";
import { X } from "lucide-react";
import { useState } from "react";

const linkClass =
  "block w-fit py-2 text-4xl font-normal tracking-[0.06em] text-foreground/80 uppercase transition-colors duration-300 hover:text-foreground focus-visible:text-foreground focus-visible:outline-hidden sm:text-5xl";

// The site menu: a black panel that slides in from the right over the page,
// leaving a strip of the page visible on the left.
export function SidePanel() {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <button
          type="button"
          aria-label="Open menu"
          className="group flex size-9 flex-col items-end justify-center gap-[7px] text-foreground focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
        >
          <span aria-hidden="true" className="block h-px w-7 bg-current" />
          <span
            aria-hidden="true"
            className="block h-px w-4 bg-current transition-[width] duration-300 group-hover:w-7"
          />
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-background/50 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-y-0 right-0 z-50 flex w-[80vw] flex-col overflow-hidden border-l border-foreground/35 bg-background duration-500 ease-out data-[state=closed]:animate-out data-[state=closed]:slide-out-to-right data-[state=open]:animate-in data-[state=open]:slide-in-from-right sm:w-[min(70vw,40rem)]"
        >
          <Dialog.Title className="sr-only">Menu</Dialog.Title>

          {/* Soft glow behind the links. */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 -left-[10%] h-[32rem] w-[120%] -translate-y-1/2 rounded-full bg-foreground/15 blur-[90px]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-[58%] -left-[20%] h-28 w-[70%] rounded-full bg-foreground/25 blur-[50px]"
          />

          <Dialog.Close asChild>
            <button
              type="button"
              aria-label="Close menu"
              className="relative mt-8 ml-6 flex size-11 items-center justify-center text-foreground transition-transform duration-300 hover:rotate-90 focus-visible:outline-2 focus-visible:outline-ring sm:ml-10"
            >
              <X className="size-8" strokeWidth={1.5} />
            </button>
          </Dialog.Close>

          <nav aria-label="Menu" className="relative my-auto flex flex-col gap-3 pb-16 pl-[22%] sm:gap-4">
            <Link to="/" onClick={close} className={linkClass}>
              Home
            </Link>
            <Link to="/about" onClick={close} className={linkClass}>
              About
            </Link>
            <Link to="/" hash="work" onClick={close} className={linkClass}>
              Projects
            </Link>
            <Link to="/blogs" onClick={close} className={linkClass}>
              Blogs
            </Link>
            <Link to="/contact" onClick={close} className={linkClass}>
              Contact
            </Link>
          </nav>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
