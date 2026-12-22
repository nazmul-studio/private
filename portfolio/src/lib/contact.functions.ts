import { createServerFn } from "@tanstack/react-start";

import { contactSchema } from "@/lib/contact";
import { getEnv } from "@/lib/env";

// Stores a contact message. It is read in the vault's portfolio admin page.
export const submitContact = createServerFn({ method: "POST" })
  .inputValidator((input) => contactSchema.parse(input))
  .handler(async ({ data }) => {
    const { name, email, company, budget, message, website } = data;
    if (website !== "") return { ok: true }; // a bot: pretend it worked, store nothing
    try {
      await getEnv()
        .DB.prepare(
          "INSERT INTO portfolio_contacts(id,name,email,company,budget,message,created_at) VALUES(?,?,?,?,?,?,?)",
        )
        .bind(crypto.randomUUID(), name, email, company, budget, message, Date.now())
        .run();
      return { ok: true };
    } catch (error) {
      console.error("Could not store contact message", (error as Error).message);
      return { ok: false };
    }
  });
